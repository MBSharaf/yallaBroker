using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Crm.Application;

public interface IDealService
{
    Task<Result<DealDetailDto>> ConvertLeadToDealAsync(Guid leadId, ConvertLeadToDealRequest request, CancellationToken ct = default);
    Task<Result<DealDetailDto>> CreateDealAsync(CreateDealRequest request, CancellationToken ct = default);
    Task<Result<PagedResult<DealSummaryDto>>> ListDealsAsync(DealFilter filter, CancellationToken ct = default);
    Task<Result<DealDetailDto>> GetDealDetailAsync(Guid dealId, CancellationToken ct = default);
    Task<Result<DealSummaryDto>> UpdateDealAsync(Guid dealId, UpdateDealRequest request, CancellationToken ct = default);
    Task<Result<DealSummaryDto>> TransitionStatusAsync(Guid dealId, TransitionDealStatusRequest request, CancellationToken ct = default);
    Task<Result<CrmNoteDto>> AddNoteAsync(Guid dealId, AddCrmNoteRequest request, CancellationToken ct = default);
    Task<Result<PrepareDealDocumentResponse>> PrepareDocumentUploadAsync(Guid dealId, PrepareDealDocumentRequest request, CancellationToken ct = default);
    Task<Result<DealDocumentDto>> ConfirmDocumentUploadAsync(Guid dealId, Guid documentId, CancellationToken ct = default);
    Task<Result<MyBusinessPipelineDto>> GetMyBusinessPipelineAsync(LeadFilter leadFilter, DealFilter dealFilter, CancellationToken ct = default);
}

/// <summary>
/// Manages the 11-stage Deal lifecycle, atomic ROWVERSION unit lock synchronization with Catalog,
/// Dual-Layer Internal Notes/Documents protection, and Brokerage My Business Pipeline.
/// </summary>
public sealed class DealService(
    CrmDbContext db,
    LeadService leadService,
    ICatalogUnitLifecycleWriter catalogWriter,
    ICompanyDirectory companies,
    IBrokerageTeamScopeReader teamScopeReader,
    ICrmAudienceReader crmAudience,
    IObjectStorage storage,
    IPermissionEvaluator permissionEvaluator,
    ClientProtectionService protection,
    UnitHoldLocks holds,
    DealUnitLock unitLock,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IDealService
{
    private const int MaxPageSize = 100;
    private const byte CatalogUnitStatusReserved = 2;
    private const byte CatalogUnitStatusSold = 3;

    public async Task<Result<DealDetailDto>> ConvertLeadToDealAsync(Guid leadId, ConvertLeadToDealRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developer employees can convert a lead into a deal.");
        }

        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == leadId && l.DeveloperTenantId == tenantId, ct);
        if (lead is null) return Error.NotFound("LEAD_NOT_FOUND", "Lead not found.");

        if (lead.Status == LeadStatus.Converted || lead.ConvertedDealId.HasValue)
        {
            return Error.Conflict("LEAD_ALREADY_CONVERTED", "This lead has already been converted into a deal.");
        }

        if (lead.Status is LeadStatus.Rejected or LeadStatus.Archived)
        {
            return Error.Conflict("LEAD_NOT_CONVERTIBLE", "Rejected or archived leads cannot be converted into a deal.");
        }

        if (await db.Deals.AnyAsync(DealRules.IsOpenFor(lead.Id), ct))
        {
            return DealRules.AlreadyOpen;
        }

        var unitId = request.UnitId ?? lead.UnitId;
        string? unitCode = lead.UnitCode;
        var dealValue = request.DealValue;
        var currency = string.IsNullOrWhiteSpace(request.CurrencyCode) ? lead.CurrencyCode : request.CurrencyCode.Trim().ToUpperInvariant();

        if (unitId.HasValue)
        {
            var unitCheck = await catalogWriter.GetDeveloperUnitAsync(tenantId, unitId.Value, ct);
            if (unitCheck.IsFailure || unitCheck.Value!.ProjectId != lead.ProjectId)
            {
                return Error.NotFound("UNIT_NOT_FOUND", "Unit not found in the lead's project.");
            }
            unitCode = unitCheck.Value.UnitCode;
            if (dealValue <= 0m) dealValue = unitCheck.Value.Price;
            currency = unitCheck.Value.CurrencyCode;
        }

        var responsibleId = request.ResponsibleEmployeeUserId ?? lead.AssignedEmployeeUserId ?? userId;
        var (empExists, empName) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, responsibleId, ct);
        if (!empExists || empName is null)
        {
            return Error.NotFound("EMPLOYEE_NOT_FOUND", "Responsible employee is not an active member of your company.");
        }

        var now = clock.UtcNow;
        var dealRef = LeadService.GenerateReference("DEAL", now);

        // If initial deal status locks the unit (Reserved / Sold), lock unit atomically BEFORE creating the Deal!
        if (unitId.HasValue && request.InitialStatus is DealStatus.Reserved or DealStatus.Sold)
        {
            var targetUnitStatus = request.InitialStatus == DealStatus.Sold ? CatalogUnitStatusSold : CatalogUnitStatusReserved;
            var lockRes = await catalogWriter.SyncUnitStatusForDealAsync(
                tenantId, unitId.Value, targetUnitStatus, await holds.TurnIntoDealAsync(unitId.Value, lead.BrokerageTenantId, ct), request.UnitRowVersion, dealRef, ct);
            if (lockRes.IsFailure) return lockRes.Error;
        }

        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? "Developer";
        var prevLeadStatus = lead.Status;

        var deal = Deal.Create(
            dealRef, lead.Id, lead.ReferenceCode,
            lead.DeveloperTenantId, lead.DeveloperName,
            lead.BrokerageTenantId, lead.BrokerageName,
            lead.BrokerUserId, lead.BrokerDisplayName,
            lead.ProjectId, lead.ProjectName,
            unitId, unitCode,
            lead.CustomerFullName, lead.CustomerPhone,
            dealValue, currency, request.DisclosedCommissionNote,
            request.InitialStatus, responsibleId, empName, now);

        db.Deals.Add(deal);
        lead.MarkConverted(deal.Id, now);
        await protection.KeepOpenAsync(lead, ct);

        db.LeadHistory.Add(LeadHistory.Create(
            lead.Id, lead.DeveloperTenantId, lead.BrokerageTenantId, userId, actorName, CompanyType.Developer,
            "LEAD_CONVERTED_TO_DEAL", prevLeadStatus, LeadStatus.Converted,
            $"Converted to Deal {dealRef} ({request.InitialStatus}).", now));

        db.DealHistory.Add(DealHistory.Create(
            deal.Id, deal.DeveloperTenantId, deal.BrokerageTenantId, userId, actorName, CompanyType.Developer,
            "DEAL_CREATED_FROM_LEAD", null, deal.Status,
            $"Created Deal {dealRef} from CIL {lead.ReferenceCode}.", now));

        db.ActivityLogs.Add(ActivityLog.Create(
            tenantId, userId, tenantContext.ActorType, "DEAL_CREATED", nameof(Deal), deal.Id.ToString(),
            $"Converted {lead.ReferenceCode} into Deal {dealRef}.", now));

        db.AddAuditEntry(clock, new AuditEntry(
            "LEAD_CONVERTED_TO_DEAL", nameof(Deal), deal.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { deal.DealReference, lead.ReferenceCode, deal.DealValue, deal.Status })));

        db.AddOutboxEvent(new CrmNotificationOutboxDomainEvent(new CrmNotificationOutboxPayload(
            Guid.CreateVersion7(), now, CrmNotificationKind.DealStatusChanged,
            deal.DeveloperTenantId, deal.BrokerageTenantId,
            TargetUserId: deal.BrokerUserId, TargetTenantId: deal.BrokerageTenantId,
            NotifyDeveloperLeadTeam: false, IsHighPriority: true,
            TitleEn: $"Lead {lead.ReferenceCode} converted to Deal {dealRef}",
            TitleAr: $"العميل {lead.ReferenceCode} بقى صفقة {dealRef}",
            BodyEn: $"{deal.DeveloperName} opened Deal {dealRef} ({deal.ProjectName}) at status {deal.Status}.",
            BodyAr: $"{deal.DeveloperName} فتحت الصفقة على مشروع {deal.ProjectName}.",
            DeepLink: $"/portal/pipeline?dealId={deal.Id}",
            EntityType: nameof(Deal), EntityId: deal.Id)), tenantId);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (DealRules.IsSecondOpenDeal(ex))
        {
            return DealRules.AlreadyOpen;
        }

        return await GetDealDetailAsync(deal.Id, ct);
    }

    public async Task<Result<DealDetailDto>> CreateDealAsync(CreateDealRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developer employees can create deals.");
        }

        var projRes = await catalogWriter.GetDeveloperProjectAsync(tenantId, request.ProjectId, ct);
        if (projRes.IsFailure) return projRes.Error;

        string? unitCode = null;
        var dealValue = request.DealValue;
        var currency = string.IsNullOrWhiteSpace(request.CurrencyCode) ? "EGP" : request.CurrencyCode.Trim().ToUpperInvariant();

        if (request.UnitId.HasValue)
        {
            var unitRes = await catalogWriter.GetDeveloperUnitAsync(tenantId, request.UnitId.Value, ct);
            if (unitRes.IsFailure || unitRes.Value!.ProjectId != request.ProjectId)
            {
                return Error.NotFound("UNIT_NOT_FOUND", "Unit not found in the selected project.");
            }
            unitCode = unitRes.Value.UnitCode;
            if (dealValue <= 0m) dealValue = unitRes.Value.Price;
            currency = unitRes.Value.CurrencyCode;
        }

        var devName = await companies.GetNameAsync(tenantId, ct) ?? "Developer";
        var brokName = await companies.GetNameAsync(request.BrokerageTenantId, ct);
        if (brokName is null) return Error.NotFound("BROKERAGE_NOT_FOUND", "Brokerage company not found.");

        var responsibleId = request.ResponsibleEmployeeUserId ?? userId;
        var (empExists, empName) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, responsibleId, ct);
        if (!empExists || empName is null) return Error.NotFound("EMPLOYEE_NOT_FOUND", "Responsible employee not found.");

        var brokerUserId = request.BrokerUserId ?? userId;
        var (_, brokerNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(request.BrokerageTenantId, brokerUserId, ct);
        var brokerName = brokerNameRaw ?? brokName;

        var now = clock.UtcNow;
        var dealRef = LeadService.GenerateReference("DEAL", now);

        if (request.UnitId.HasValue && request.InitialStatus is DealStatus.Reserved or DealStatus.Sold)
        {
            var targetUnitStatus = request.InitialStatus == DealStatus.Sold ? CatalogUnitStatusSold : CatalogUnitStatusReserved;
            var lockRes = await catalogWriter.SyncUnitStatusForDealAsync(
                tenantId, request.UnitId.Value, targetUnitStatus, await holds.TurnIntoDealAsync(request.UnitId.Value, request.BrokerageTenantId, ct), request.UnitRowVersion, dealRef, ct);
            if (lockRes.IsFailure) return lockRes.Error;
        }

        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? "Developer";

        var deal = Deal.Create(
            dealRef, null, null,
            tenantId, devName, request.BrokerageTenantId, brokName, brokerUserId, brokerName,
            request.ProjectId, projRes.Value!.ProjectName, request.UnitId, unitCode,
            request.CustomerFullName, request.CustomerPhone,
            dealValue, currency, request.DisclosedCommissionNote,
            request.InitialStatus, responsibleId, empName, now);

        db.Deals.Add(deal);
        db.DealHistory.Add(DealHistory.Create(
            deal.Id, tenantId, request.BrokerageTenantId, userId, actorName, CompanyType.Developer,
            "DEAL_CREATED", null, deal.Status, $"Created Deal {dealRef} ({deal.ProjectName}).", now));
        db.AddAuditEntry(clock, new AuditEntry("DEAL_CREATED", nameof(Deal), deal.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { deal.DealReference, deal.DealValue, deal.Status })));

        await db.SaveChangesAsync(ct);
        return await GetDealDetailAsync(deal.Id, ct);
    }

    public async Task<Result<PagedResult<DealSummaryDto>>> ListDealsAsync(DealFilter filter, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        var query = await BuildScopedDealsQueryAsync(tenantId, userId, companyType, ct);
        if (query is null) return Error.Forbidden("ACCESS_FORBIDDEN", "Missing required deal view permission.");

        query = ApplyDealFilter(query, filter);

        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize <= 0 ? 25 : filter.PageSize, 1, MaxPageSize);
        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(d => d.LastActivityAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(d => ToSummary(d))
            .ToListAsync(ct);

        return Result<PagedResult<DealSummaryDto>>.Success(new PagedResult<DealSummaryDto>(items, total, page, pageSize));
    }

    public async Task<Result<DealDetailDto>> GetDealDetailAsync(Guid dealId, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        var query = await BuildScopedDealsQueryAsync(tenantId, userId, companyType, ct);
        if (query is null) return Error.Forbidden("ACCESS_FORBIDDEN", "Missing required deal view permission.");

        var deal = await query.FirstOrDefaultAsync(d => d.Id == dealId, ct);
        if (deal is null) return Error.NotFound("DEAL_NOT_FOUND", "Deal not found.");

        // Dual-layer InternalNotes & InternalDocuments protection (LINQ + SQL Server RLS)
        var notesQuery = db.DealNotes.AsNoTracking().Where(n => n.DealId == dealId);
        var docsQuery = db.DealDocuments.AsNoTracking().Where(d => d.DealId == dealId && d.IsVerified);
        if (companyType == CompanyType.Brokerage)
        {
            notesQuery = notesQuery.Where(n => !n.IsInternal);
            docsQuery = docsQuery.Where(d => !d.IsInternal);
        }

        var notes = await notesQuery
            .OrderBy(n => n.CreatedAtUtc)
            .Select(n => new CrmNoteDto(n.Id, n.AuthorUserId, n.AuthorDisplayName, n.AuthorCompanyType, n.Content, n.IsInternal, n.CreatedAtUtc))
            .ToListAsync(ct);

        var history = await db.DealHistory.AsNoTracking()
            .Where(h => h.DealId == dealId)
            .OrderByDescending(h => h.OccurredAtUtc)
            .Take(50)
            .Select(h => new DealHistoryItemDto(h.Id, h.ActorUserId, h.ActorDisplayName, h.ActorCompanyType, h.EventType, h.FromStatus, h.ToStatus, h.Summary, h.OccurredAtUtc))
            .ToListAsync(ct);

        var now = clock.UtcNow;
        var rawDocs = await docsQuery.OrderByDescending(d => d.CreatedAtUtc).Take(30).ToListAsync(ct);
        var docs = rawDocs.Select(d => ToDocDto(d, now)).ToList();

        return Result<DealDetailDto>.Success(new DealDetailDto(ToSummary(deal), notes, history, docs));
    }

    public async Task<Result<DealSummaryDto>> UpdateDealAsync(Guid dealId, UpdateDealRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developer employees can update deal details.");
        }

        var deal = await db.Deals.FirstOrDefaultAsync(d => d.Id == dealId && d.DeveloperTenantId == tenantId, ct);
        if (deal is null) return Error.NotFound("DEAL_NOT_FOUND", "Deal not found.");

        var unitId = request.UnitId;
        string? unitCode = null;
        if (unitId.HasValue)
        {
            var unitRes = await catalogWriter.GetDeveloperUnitAsync(tenantId, unitId.Value, ct);
            if (unitRes.IsFailure || unitRes.Value!.ProjectId != deal.ProjectId)
            {
                return Error.NotFound("UNIT_NOT_FOUND", "Unit does not belong to the deal's project.");
            }
            unitCode = unitRes.Value.UnitCode;
        }

        string? empName = deal.ResponsibleEmployeeDisplayName;
        if (request.ResponsibleEmployeeUserId.HasValue)
        {
            var (exists, name) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, request.ResponsibleEmployeeUserId.Value, ct);
            if (!exists || name is null) return Error.NotFound("EMPLOYEE_NOT_FOUND", "Responsible employee not found.");
            empName = name;
        }

        var now = clock.UtcNow;
        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        deal.UpdateDetails(unitId, unitCode, request.DealValue, request.CurrencyCode, request.DisclosedCommissionNote, request.ResponsibleEmployeeUserId, empName, now);

        db.DealHistory.Add(DealHistory.Create(
            deal.Id, deal.DeveloperTenantId, deal.BrokerageTenantId, userId, actorNameRaw ?? "Developer",
            CompanyType.Developer, "DEAL_UPDATED", deal.Status, deal.Status,
            $"Updated Deal {deal.DealReference} (Value: {deal.DealValue:N2} {deal.CurrencyCode}).", now));
        db.AddAuditEntry(clock, new AuditEntry("DEAL_UPDATED", nameof(Deal), deal.Id.ToString()));

        await db.SaveChangesAsync(ct);
        return Result<DealSummaryDto>.Success(ToSummary(deal));
    }

    public async Task<Result<DealSummaryDto>> TransitionStatusAsync(Guid dealId, TransitionDealStatusRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developer employees can transition deal lifecycle stages.");
        }

        var deal = await db.Deals.FirstOrDefaultAsync(d => d.Id == dealId && d.DeveloperTenantId == tenantId, ct);
        if (deal is null) return Error.NotFound("DEAL_NOT_FOUND", "Deal not found.");

        if (request.RowVersion is { Length: > 0 })
        {
            db.Entry(deal).Property(d => d.RowVersion).OriginalValue = request.RowVersion;
        }

        var prevStatus = deal.Status;
        if (prevStatus == request.TargetStatus)
        {
            return Result<DealSummaryDto>.Success(ToSummary(deal));
        }

        var now = clock.UtcNow;
        var lead = deal.LeadId is { } leadId ? await db.Leads.FirstOrDefaultAsync(l => l.Id == leadId, ct) : null;
        if (lead is not null && lead.ConvertedDealId is null && DealRules.IsAgreed(request.TargetStatus))
        {
            // The client becomes part of the deal once the developer agrees to a deal that the broker offered.
            var (protectionDays, _) = await protection.GetRulesAsync(tenantId, ct);
            lead.MarkConverted(deal.Id, now);
            var taken = await protection.TakeAsync(lead, protectionDays, ct);
            if (taken.IsFailure) return taken.Error;
            await protection.KeepOpenAsync(lead, ct);
        }

        // ATOMIC UNIT AVAILABILITY LOCK (FR-25 + PART 7.5):
        // Moving to Reserved or Sold locks the linked unit atomically via ROWVERSION & conditional SQL UPDATE!
        if (deal.UnitId.HasValue && request.TargetStatus is DealStatus.Reserved or DealStatus.Sold)
        {
            var targetUnitStatus = request.TargetStatus == DealStatus.Sold ? CatalogUnitStatusSold : CatalogUnitStatusReserved;
            var allowFromReserved = prevStatus is DealStatus.Reserved or DealStatus.Contracted
                || await holds.TurnIntoDealAsync(deal.UnitId.Value, deal.BrokerageTenantId, ct);
            var syncRes = await catalogWriter.SyncUnitStatusForDealAsync(
                tenantId, deal.UnitId.Value, targetUnitStatus, allowFromReserved, request.UnitRowVersion, deal.DealReference, ct);
            if (syncRes.IsFailure) return syncRes.Error;
        }

        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? "Developer";

        var heldUnit = deal.HoldsUnit;
        deal.TransitionStatus(request.TargetStatus, request.Reason, now);
        if (deal.Status is DealStatus.Lost or DealStatus.Rejected && lead is not null && lead.ConvertedDealId == deal.Id)
        {
            await protection.ReleaseAsync(lead, ct);
        }

        db.DealHistory.Add(DealHistory.Create(
            deal.Id, deal.DeveloperTenantId, deal.BrokerageTenantId, userId, actorName, CompanyType.Developer,
            "DEAL_STATUS_CHANGED", prevStatus, deal.Status,
            $"{actorName} changed Deal {deal.DealReference} from {prevStatus} to {deal.Status}.", now));

        db.AddAuditEntry(clock, new AuditEntry(
            "DEAL_STATUS_CHANGED", nameof(Deal), deal.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { Status = prevStatus }),
            NewValuesJson: AuditJson.Serialize(new { Status = deal.Status, request.Reason })));

        db.AddOutboxEvent(new CrmNotificationOutboxDomainEvent(new CrmNotificationOutboxPayload(
            Guid.CreateVersion7(), now, CrmNotificationKind.DealStatusChanged,
            deal.DeveloperTenantId, deal.BrokerageTenantId,
            TargetUserId: deal.BrokerUserId, TargetTenantId: deal.BrokerageTenantId,
            NotifyDeveloperLeadTeam: false, IsHighPriority: deal.Status is DealStatus.Reserved or DealStatus.Contracted or DealStatus.Sold,
            TitleEn: $"Deal {deal.DealReference} moved to {deal.Status}",
            TitleAr: $"الصفقة {deal.DealReference} بقت: {StageAr(deal.Status)}",
            BodyEn: $"{deal.DeveloperName} updated {deal.CustomerFullName} ({deal.ProjectName}) to {deal.Status}.",
            BodyAr: $"{deal.DeveloperName} حدّثت صفقة العميل {deal.CustomerFullName} ({deal.ProjectName}).",
            DeepLink: $"/portal/pipeline?dealId={deal.Id}",
            EntityType: nameof(Deal), EntityId: deal.Id)), tenantId);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Error.Conflict("DEAL_CONCURRENCY_CONFLICT", "Another employee modified this deal simultaneously. Please reload.");
        }
        catch (DbUpdateException ex) when (DealRules.IsSecondOpenDeal(ex))
        {
            return DealRules.AlreadyOpen;
        }

        if (heldUnit && deal.Status is not (DealStatus.Reserved or DealStatus.Contracted or DealStatus.Sold))
        {
            await unitLock.FreeAsync(deal, ct);
        }

        return Result<DealSummaryDto>.Success(ToSummary(deal));
    }

    public async Task<Result<CrmNoteDto>> AddNoteAsync(Guid dealId, AddCrmNoteRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        if (request.IsInternal && companyType != CompanyType.Developer)
        {
            return Error.Forbidden("INTERNAL_NOTES_DEVELOPER_ONLY", "Only developer employees can add internal deal notes.");
        }

        var deal = await db.Deals.FirstOrDefaultAsync(d => d.Id == dealId, ct);
        if (deal is null) return Error.NotFound("DEAL_NOT_FOUND", "Deal not found.");

        if (companyType == CompanyType.Brokerage && !await HasBrokerScopeAccessAsync(tenantId, userId, deal.BrokerUserId, ct))
        {
            return Error.Forbidden("DATA_SCOPE_FORBIDDEN", "Deal is outside your authorized team scope.");
        }

        var now = clock.UtcNow;
        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? (companyType == CompanyType.Developer ? "Developer" : "Broker");

        var note = DealNote.Create(deal.Id, deal.DeveloperTenantId, deal.BrokerageTenantId, userId, actorName, companyType, request.Content, request.IsInternal, now);
        db.DealNotes.Add(note);
        deal.RecordNotePreview(request.Content, request.IsInternal, now);

        if (!request.IsInternal)
        {
            db.DealHistory.Add(DealHistory.Create(
                deal.Id, deal.DeveloperTenantId, deal.BrokerageTenantId, userId, actorName, companyType,
                "DEAL_NOTE_ADDED", deal.Status, deal.Status, $"{actorName} added a note.", now));
        }

        await db.SaveChangesAsync(ct);
        return Result<CrmNoteDto>.Success(new CrmNoteDto(
            note.Id, note.AuthorUserId, note.AuthorDisplayName, note.AuthorCompanyType,
            note.Content, note.IsInternal, note.CreatedAtUtc));
    }

    public async Task<Result<PrepareDealDocumentResponse>> PrepareDocumentUploadAsync(Guid dealId, PrepareDealDocumentRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developer employees can upload deal documents.");
        }

        var deal = await db.Deals.AsNoTracking()
            .Where(d => d.Id == dealId && d.DeveloperTenantId == tenantId)
            .Select(d => new { d.Id, d.DeveloperTenantId, d.BrokerageTenantId })
            .FirstOrDefaultAsync(ct);
        if (deal is null) return Error.NotFound("DEAL_NOT_FOUND", "Deal not found.");

        if (!AllowedFileRules.IsSupportedMediaOrDocument(request.ContentType))
        {
            return Error.Validation("UNSUPPORTED_FILE_TYPE", "Unsupported document content type.");
        }

        var now = clock.UtcNow;
        var (_, uploaderName) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var storageKey = AllowedFileRules.NewTenantKey(tenantId, $"deals/{deal.Id:N}", request.Category.ToString(), request.ContentType);
        var presigned = storage.CreateObjectUploadUrl(storageKey, request.ContentType.Trim().ToLowerInvariant(), now);

        var doc = DealDocument.CreatePending(
            deal.Id, deal.DeveloperTenantId, deal.BrokerageTenantId, userId, uploaderName ?? "Developer",
            storageKey, request.FileName, request.ContentType, request.SizeBytes, request.Category, request.IsInternal, now);
        db.DealDocuments.Add(doc);
        await db.SaveChangesAsync(ct);

        return Result<PrepareDealDocumentResponse>.Success(new PrepareDealDocumentResponse(
            doc.Id, presigned.StorageKey, presigned.Url, presigned.Method, presigned.ExpiresAtUtc, presigned.RequiredHeaders));
    }

    public async Task<Result<DealDocumentDto>> ConfirmDocumentUploadAsync(Guid dealId, Guid documentId, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out _, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developer employees can confirm deal documents.");
        }

        var doc = await db.DealDocuments.FirstOrDefaultAsync(d => d.Id == documentId && d.DealId == dealId && d.DeveloperTenantId == tenantId, ct);
        if (doc is null) return Error.NotFound("DOCUMENT_NOT_FOUND", "Deal document not found.");

        var inspected = await storage.InspectObjectAsync(doc.StorageKey, ct);
        if (inspected is null) return Error.Validation("DOCUMENT_NOT_UPLOADED", "Uploaded file not found in storage.");

        if (inspected.SizeBytes <= 0 || inspected.SizeBytes > AllowedFileRules.MaxMediaBytes
            || !AllowedFileRules.MatchesMagicBytes(inspected.Head, doc.ContentType))
        {
            await storage.DeleteObjectAsync(doc.StorageKey, ct);
            return Error.Validation("FILE_CONTENT_MISMATCH", "File content failed magic-byte or size inspection.");
        }

        var now = clock.UtcNow;
        doc.MarkVerified(inspected.SizeBytes, now);
        await db.SaveChangesAsync(ct);

        return Result<DealDocumentDto>.Success(ToDocDto(doc, now));
    }

    public async Task<Result<MyBusinessPipelineDto>> GetMyBusinessPipelineAsync(LeadFilter leadFilter, DealFilter dealFilter, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only approved brokerage employees can access My Business Pipeline.");
        }

        var leadsQuery = await leadService.BuildScopedLeadsQueryAsync(tenantId, userId, companyType, ct);
        var dealsQuery = await BuildScopedDealsQueryAsync(tenantId, userId, companyType, ct);
        if (leadsQuery is null && dealsQuery is null)
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Missing required pipeline view permissions.");
        }

        var leadCounts = leadsQuery is null
            ? []
            : await leadsQuery.GroupBy(l => l.Status).Select(g => new { Status = g.Key, Count = g.Count() }).ToListAsync(ct);

        var dealStats = dealsQuery is null
            ? []
            : await dealsQuery.GroupBy(d => d.Status).Select(g => new { Status = g.Key, Count = g.Count(), Value = g.Sum(x => x.DealValue) }).ToListAsync(ct);

        var pagedLeads = leadsQuery is null
            ? new PagedResult<LeadSummaryDto>([], 0, 1, 25)
            : await LeadService.ReadPageAsync(LeadService.ApplyLeadFilter(leadsQuery, leadFilter), leadFilter, ct);

        var pagedDeals = dealsQuery is null
            ? new PagedResult<DealSummaryDto>([], 0, 1, 25)
            : await ExecutePagedDealsAsync(ApplyDealFilter(dealsQuery, dealFilter), dealFilter, ct);

        int LCount(LeadStatus s) => leadCounts.FirstOrDefault(x => x.Status == s)?.Count ?? 0;
        int DCount(DealStatus s) => dealStats.FirstOrDefault(x => x.Status == s)?.Count ?? 0;

        var totalSoldValue = dealStats.FirstOrDefault(x => x.Status == DealStatus.Sold)?.Value ?? 0m;
        var activeDeals = dealStats
            .Where(x => x.Status is not (DealStatus.Sold or DealStatus.Lost or DealStatus.Rejected))
            .Sum(x => x.Count);

        return Result<MyBusinessPipelineDto>.Success(new MyBusinessPipelineDto(
            TotalLeads: leadCounts.Sum(x => x.Count),
            PendingLeads: LCount(LeadStatus.Pending) + LCount(LeadStatus.UnderReview) + LCount(LeadStatus.UpdateRequested),
            AcceptedLeads: LCount(LeadStatus.Accepted) + LCount(LeadStatus.Converted),
            TotalDeals: dealStats.Sum(x => x.Count),
            ActiveDeals: activeDeals,
            ReservedOrContractedDeals: DCount(DealStatus.Reserved) + DCount(DealStatus.Contracted),
            SoldDeals: DCount(DealStatus.Sold),
            TotalSoldValue: totalSoldValue,
            Leads: pagedLeads,
            Deals: pagedDeals));
    }

    private static async Task<PagedResult<DealSummaryDto>> ExecutePagedDealsAsync(IQueryable<Deal> query, DealFilter filter, CancellationToken ct)
    {
        var page = Math.Max(1, filter.Page);
        var size = Math.Clamp(filter.PageSize <= 0 ? 25 : filter.PageSize, 1, MaxPageSize);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(d => d.LastActivityAtUtc).Skip((page - 1) * size).Take(size)
            .Select(d => ToSummary(d)).ToListAsync(ct);
        return new PagedResult<DealSummaryDto>(items, total, page, size);
    }

    private async Task<IQueryable<Deal>?> BuildScopedDealsQueryAsync(Guid tenantId, Guid userId, CompanyType companyType, CancellationToken ct)
    {
        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(userId, tenantId, tenantContext.ActorType, companyType, ct);
        if (effective is null) return null;

        if (companyType == CompanyType.Developer)
        {
            if (!effective.Permissions.Contains(P.Deals.View)) return null;
            var query = db.Deals.AsNoTracking().Where(d => d.DeveloperTenantId == tenantId);
            if (effective.DataScope == DataScope.Own)
            {
                query = query.Where(d => d.ResponsibleEmployeeUserId == userId || d.ResponsibleEmployeeUserId == null);
            }
            return query;
        }

        if (companyType == CompanyType.Brokerage)
        {
            if (!effective.Permissions.Contains(P.Pipeline.DealsView)) return null;
            var query = db.Deals.AsNoTracking().Where(d => d.BrokerageTenantId == tenantId);
            if (effective.DataScope == DataScope.Own) return query.Where(d => d.BrokerUserId == userId);
            if (effective.DataScope == DataScope.Team)
            {
                var members = await teamScopeReader.GetScopedMembersAsync(tenantId, userId, DataScope.Team, effective.TeamId, ct);
                var ids = members.Select(m => m.UserId).ToHashSet();
                ids.Add(userId);
                return query.Where(d => ids.Contains(d.BrokerUserId));
            }
            return query;
        }

        return null;
    }

    private async Task<bool> HasBrokerScopeAccessAsync(Guid tenantId, Guid userId, Guid dealBrokerUserId, CancellationToken ct)
    {
        if (dealBrokerUserId == userId) return true;
        var eff = await permissionEvaluator.GetEffectivePermissionsAsync(userId, tenantId, tenantContext.ActorType, CompanyType.Brokerage, ct);
        if (eff is null) return false;
        if (eff.DataScope == DataScope.Company) return true;
        if (eff.DataScope == DataScope.Team)
        {
            var members = await teamScopeReader.GetScopedMembersAsync(tenantId, userId, DataScope.Team, eff.TeamId, ct);
            return members.Any(m => m.UserId == dealBrokerUserId);
        }
        return false;
    }

    private static IQueryable<Deal> ApplyDealFilter(IQueryable<Deal> query, DealFilter filter)
    {
        if (filter.DeveloperId.HasValue) query = query.Where(d => d.DeveloperTenantId == filter.DeveloperId.Value);
        if (filter.BrokerageId.HasValue) query = query.Where(d => d.BrokerageTenantId == filter.BrokerageId.Value);
        if (filter.ProjectId.HasValue) query = query.Where(d => d.ProjectId == filter.ProjectId.Value);
        if (filter.UnitId.HasValue) query = query.Where(d => d.UnitId == filter.UnitId.Value);
        if (filter.Status.HasValue) query = query.Where(d => d.Status == filter.Status.Value);
        if (filter.ResponsibleEmployeeId.HasValue) query = query.Where(d => d.ResponsibleEmployeeUserId == filter.ResponsibleEmployeeId.Value);
        if (filter.MinValue.HasValue) query = query.Where(d => d.DealValue >= filter.MinValue.Value);
        if (filter.MaxValue.HasValue) query = query.Where(d => d.DealValue <= filter.MaxValue.Value);
        if (filter.CreatedFromUtc.HasValue) query = query.Where(d => d.CreatedAtUtc >= filter.CreatedFromUtc.Value);
        if (filter.CreatedToUtc.HasValue) query = query.Where(d => d.CreatedAtUtc <= filter.CreatedToUtc.Value);
        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var term = filter.Search.Trim();
            query = query.Where(d =>
                d.DealReference.Contains(term)
                || d.CustomerFullName.Contains(term)
                || d.ProjectName.Contains(term)
                || d.DeveloperName.Contains(term)
                || d.BrokerageName.Contains(term)
                || (d.UnitCode != null && d.UnitCode.Contains(term)));
        }
        return query;
    }

    private DealDocumentDto ToDocDto(DealDocument doc, DateTime now)
    {
        var download = storage.CreateObjectDownloadUrl(doc.StorageKey, now);
        return new DealDocumentDto(
            doc.Id, doc.FileName, doc.ContentType, doc.SizeBytes, doc.Category,
            doc.IsInternal, doc.UploaderDisplayName, download.Url, download.ExpiresAtUtc, doc.CreatedAtUtc);
    }

    /// <summary>The stage as the Arabic screens name it.</summary>
    private static string StageAr(DealStatus status) => status switch
    {
        DealStatus.NewLead => "جديدة",
        DealStatus.UnderReview => "تحت المراجعة",
        DealStatus.Accepted => "مقبولة",
        DealStatus.Contacted => "تواصل",
        DealStatus.Viewing => "معاينة",
        DealStatus.Negotiation => "تفاوض",
        DealStatus.Reserved => "محجوزة",
        DealStatus.Contracted => "تعاقد",
        DealStatus.Sold => "اتباعت",
        DealStatus.Lost => "ماتمتش",
        _ => "اترفضت"
    };

    private static DealSummaryDto ToSummary(Deal d) => new(
        d.Id, d.DealReference, d.LeadId, d.LeadReferenceCode,
        d.DeveloperTenantId, d.DeveloperName, d.BrokerageTenantId, d.BrokerageName,
        d.BrokerUserId, d.BrokerDisplayName, d.ProjectId, d.ProjectName, d.UnitId, d.UnitCode,
        d.CustomerFullName, d.CustomerPhone, d.DealValue, d.CurrencyCode, d.DisclosedCommissionNote,
        d.Status, d.StatusReason, d.ResponsibleEmployeeUserId, d.ResponsibleEmployeeDisplayName,
        d.ReservedAtUtc, d.ContractedAtUtc, d.ClosedAtUtc, d.LastNotePreview, d.LastActivityAtUtc, d.CreatedAtUtc, d.RowVersion, d.ResponseDueAtUtc);
}

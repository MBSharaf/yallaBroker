using System.Security.Cryptography;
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

public interface ILeadService
{
    Task<Result<CilReceiptDto>> RegisterLeadAsync(RegisterLeadRequest request, CancellationToken ct = default);
    Task<Result<PagedResult<LeadSummaryDto>>> ListLeadsAsync(LeadFilter filter, CancellationToken ct = default);
    Task<Result<LeadDetailDto>> GetLeadDetailAsync(Guid leadId, CancellationToken ct = default);
    Task<Result<LeadSummaryDto>> UpdateLeadByBrokerAsync(Guid leadId, UpdateLeadByBrokerRequest request, CancellationToken ct = default);
    Task<Result<LeadSummaryDto>> UpdateLeadByDeveloperAsync(Guid leadId, UpdateLeadByDeveloperRequest request, CancellationToken ct = default);
    Task<Result<LeadSummaryDto>> ReviewLeadAsync(Guid leadId, ReviewLeadRequest request, CancellationToken ct = default);
    Task<Result<LeadSummaryDto>> AssignEmployeeAsync(Guid leadId, AssignEmployeeRequest request, CancellationToken ct = default);
    Task<Result<CrmNoteDto>> AddNoteAsync(Guid leadId, AddCrmNoteRequest request, CancellationToken ct = default);
    Task<Result> ArchiveLeadAsync(Guid leadId, CancellationToken ct = default);
}

/// <summary>
/// Manages Customer Information Leads (CIL) with:
/// - Certified immutable reference code &amp; UTC submission timestamp (FR-24)
/// - Strict broker core-field edit lock once Developer accepts/rejects/converts (409 LEAD_CORE_LOCKED)
/// - Dual-layer Developer InternalNotes isolation (DTO + SQL Server RLS fn_CrmNoteVisibilityPredicate)
/// - Server-enforced Own / Team / Company DataScope filtering
/// </summary>
public sealed class LeadService(
    CrmDbContext db,
    ICompanyDirectory companies,
    IBrokerageCompanyReader brokerageReader,
    IBrokerageTeamScopeReader teamScopeReader,
    IMarketplaceCatalogReader catalogReader,
    ICatalogUnitLifecycleWriter catalogWriter,
    ICrmAudienceReader crmAudience,
    IPermissionEvaluator permissionEvaluator,
    ClientProtectionService protection,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : ILeadService
{
    private const int MaxPageSize = 100;

    public async Task<Result<CilReceiptDto>> RegisterLeadAsync(RegisterLeadRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var callerTenantId, out var callerUserId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Only approved company employees can register leads.");
        }

        Guid developerTenantId;
        string developerName;
        Guid brokerageTenantId;
        string brokerageName;
        Guid brokerUserId;
        string brokerDisplayName;
        string projectName;
        Guid? resolvedUnitId = null;
        string? resolvedUnitCode = null;
        string resolvedCurrency = string.IsNullOrWhiteSpace(request.CurrencyCode) ? "EGP" : request.CurrencyCode.Trim().ToUpperInvariant();

        var (_, callerNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(callerTenantId, callerUserId, ct);
        var callerName = callerNameRaw ?? (companyType == CompanyType.Developer ? "Developer Advisor" : "Broker");

        if (companyType == CompanyType.Brokerage)
        {
            var dev = await companies.GetApprovedDeveloperAsync(request.DeveloperTenantId, ct);
            if (dev is null) return Error.NotFound("DEVELOPER_NOT_FOUND", "Approved developer company not found.");

            developerTenantId = dev.Id;
            developerName = dev.Name;
            brokerageTenantId = callerTenantId;
            var brokIdentity = await brokerageReader.GetBrokerageIdentityAsync(callerTenantId, ct);
            brokerageName = brokIdentity?.Name ?? "Brokerage";
            brokerUserId = callerUserId;
            brokerDisplayName = callerName;

            // Validate project & optional unit visibility strictly through Dual-VIP MarketplaceCatalogReader!
            var project = await catalogReader.GetProjectDetailAsync(request.ProjectId, ct);
            if (project is null || project.Summary.DeveloperId != developerTenantId)
            {
                return Error.NotFound("PROJECT_NOT_FOUND", "Project is not visible or does not belong to this developer.");
            }
            projectName = project.Summary.Name;
            resolvedCurrency = project.Summary.CurrencyCode;

            if (request.UnitId.HasValue)
            {
                var unit = await catalogReader.GetUnitDetailAsync(request.UnitId.Value, ct);
                if (unit is null || unit.Summary.DeveloperId != developerTenantId || unit.Summary.ProjectId != request.ProjectId)
                {
                    return Error.NotFound("UNIT_NOT_FOUND", "Unit is not visible or does not belong to the selected project.");
                }
                resolvedUnitId = unit.Summary.Id;
                resolvedUnitCode = unit.Summary.Code;
                resolvedCurrency = unit.Summary.CurrencyCode;
            }
        }
        else
        {
            // Developer registering a lead directly (can attribute to a brokerage or self-originated)
            developerTenantId = callerTenantId;
            developerName = await companies.GetNameAsync(callerTenantId, ct) ?? "Developer";
            brokerageTenantId = request.BrokerageTenantId ?? callerTenantId;
            brokerageName = brokerageTenantId == callerTenantId
                ? developerName
                : (await companies.GetNameAsync(brokerageTenantId, ct) ?? "Brokerage");
            brokerUserId = callerUserId;
            brokerDisplayName = callerName;

            var proj = await catalogWriter.GetDeveloperProjectAsync(developerTenantId, request.ProjectId, ct);
            if (proj.IsFailure) return proj.Error;
            projectName = proj.Value!.ProjectName;

            if (request.UnitId.HasValue)
            {
                var unit = await catalogWriter.GetDeveloperUnitAsync(developerTenantId, request.UnitId.Value, ct);
                if (unit.IsFailure || unit.Value!.ProjectId != request.ProjectId)
                {
                    return Error.NotFound("UNIT_NOT_FOUND", "Unit not found in the specified project.");
                }
                resolvedUnitId = unit.Value.UnitId;
                resolvedUnitCode = unit.Value.UnitCode;
                resolvedCurrency = unit.Value.CurrencyCode;
            }
        }

        var now = clock.UtcNow;
        var referenceCode = GenerateReference("CIL", now);

        var lead = Lead.Register(
            referenceCode,
            developerTenantId,
            developerName,
            brokerageTenantId,
            brokerageName,
            brokerUserId,
            brokerDisplayName,
            request.ProjectId,
            projectName,
            resolvedUnitId,
            resolvedUnitCode,
            request.CustomerFullName,
            request.CustomerPhone,
            request.CustomerEmail,
            request.CustomerBudget,
            resolvedCurrency,
            request.LeadSource,
            submittedAtUtc: now);

        var (protectionDays, responseHours) = await protection.GetRulesAsync(developerTenantId, ct);
        var taken = await protection.TakeAsync(lead, protectionDays, ct);
        if (taken.IsFailure) return taken.Error;
        lead.ExpectAnswerWithin(responseHours, now);

        db.Leads.Add(lead);
        db.LeadHistory.Add(LeadHistory.Create(
            lead.Id, developerTenantId, brokerageTenantId, callerUserId, callerName, companyType,
            "LEAD_REGISTERED", null, LeadStatus.Pending,
            $"Registered CIL {referenceCode} for {lead.CustomerFullName} ({projectName}).", now));

        if (!string.IsNullOrWhiteSpace(request.InitialNote))
        {
            db.LeadNotes.Add(LeadNote.Create(
                lead.Id, developerTenantId, brokerageTenantId, callerUserId, callerName, companyType,
                request.InitialNote, isInternal: false, now));
            lead.RecordNotePreview(request.InitialNote, isInternal: false, now);
        }

        db.ActivityLogs.Add(ActivityLog.Create(
            callerTenantId, callerUserId, tenantContext.ActorType, "LEAD_REGISTERED", nameof(Lead), lead.Id.ToString(),
            $"Registered CIL {referenceCode} ({projectName}).", now));

        db.AddAuditEntry(clock, new AuditEntry(
            "LEAD_REGISTERED",
            nameof(Lead),
            lead.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { lead.ReferenceCode, lead.SubmittedAtUtc, lead.DeveloperTenantId, lead.ProjectId })));

        // Notify Developer lead team immediately via unified Phase 10 Notification engine
        if (companyType == CompanyType.Brokerage)
        {
            db.AddOutboxEvent(new CrmNotificationOutboxDomainEvent(new CrmNotificationOutboxPayload(
                Guid.CreateVersion7(), now, CrmNotificationKind.NewActivity,
                developerTenantId, brokerageTenantId,
                TargetUserId: null, TargetTenantId: developerTenantId, NotifyDeveloperLeadTeam: true, IsHighPriority: true,
                TitleEn: $"New Lead (CIL) {referenceCode} — {brokerageName}",
                TitleAr: $"عميل جديد ({referenceCode}) — {brokerageName}",
                BodyEn: $"{brokerDisplayName} registered {lead.CustomerFullName} for {projectName}.",
                BodyAr: $"سجّل {brokerDisplayName} العميل {lead.CustomerFullName} على مشروع {projectName}.",
                DeepLink: $"/portal/crm/leads/{lead.Id}",
                EntityType: nameof(Lead), EntityId: lead.Id)), developerTenantId);
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ClientProtectionService.IsAlreadyProtected(ex))
        {
            return ClientProtectionService.RefusedByRace;
        }

        return Result<CilReceiptDto>.Success(new CilReceiptDto(
            lead.Id, lead.ReferenceCode, lead.SubmittedAtUtc, lead.DeveloperName,
            lead.ProjectName, lead.UnitCode, lead.BrokerageName, lead.BrokerDisplayName,
            lead.CustomerFullName, lead.Status, lead.ProtectedUntilUtc, lead.ResponseDueAtUtc));
    }

    public async Task<Result<PagedResult<LeadSummaryDto>>> ListLeadsAsync(LeadFilter filter, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        var query = await BuildScopedLeadsQueryAsync(tenantId, userId, companyType, ct);
        if (query is null) return Error.Forbidden("ACCESS_FORBIDDEN", "Missing required lead view permission.");

        return Result<PagedResult<LeadSummaryDto>>.Success(await ReadPageAsync(ApplyLeadFilter(query, filter), filter, ct));
    }

    public async Task<Result<LeadDetailDto>> GetLeadDetailAsync(Guid leadId, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        var query = await BuildScopedLeadsQueryAsync(tenantId, userId, companyType, ct);
        if (query is null) return Error.Forbidden("ACCESS_FORBIDDEN", "Missing required lead view permission.");

        var lead = await query.FirstOrDefaultAsync(l => l.Id == leadId, ct);
        if (lead is null) return Error.NotFound("LEAD_NOT_FOUND", "Lead not found.");

        // Dual-Layer InternalNotes Protection:
        // Layer 1 (Application LINQ): Brokerages NEVER select rows with IsInternal == true.
        // Layer 2 (SQL Server RLS): sec.fn_CrmNoteVisibilityPredicate independently blocks IsInternal == 1 for Brokerages!
        var notesQuery = db.LeadNotes.AsNoTracking().Where(n => n.LeadId == leadId);
        if (companyType == CompanyType.Brokerage)
        {
            notesQuery = notesQuery.Where(n => !n.IsInternal);
        }

        var notes = await notesQuery
            .OrderBy(n => n.CreatedAtUtc)
            .Select(n => new CrmNoteDto(n.Id, n.AuthorUserId, n.AuthorDisplayName, n.AuthorCompanyType, n.Content, n.IsInternal, n.CreatedAtUtc))
            .ToListAsync(ct);

        var history = await db.LeadHistory.AsNoTracking()
            .Where(h => h.LeadId == leadId)
            .OrderByDescending(h => h.OccurredAtUtc)
            .Take(50)
            .Select(h => new LeadHistoryItemDto(h.Id, h.ActorUserId, h.ActorDisplayName, h.ActorCompanyType, h.EventType, h.FromStatus, h.ToStatus, h.Summary, h.OccurredAtUtc))
            .ToListAsync(ct);

        return Result<LeadDetailDto>.Success(new LeadDetailDto(ToSummary(lead), notes, history));
    }

    public async Task<Result<LeadSummaryDto>> UpdateLeadByBrokerAsync(Guid leadId, UpdateLeadByBrokerRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only brokerage employees can use the broker lead update endpoint.");
        }

        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == leadId && l.BrokerageTenantId == tenantId, ct);
        if (lead is null) return Error.NotFound("LEAD_NOT_FOUND", "Lead not found.");

        if (!await HasBrokerScopeAccessAsync(tenantId, userId, lead.BrokerUserId, ct))
        {
            return Error.Forbidden("DATA_SCOPE_FORBIDDEN", "Lead is outside your authorized team scope.");
        }

        // Core business rule (FR-24): Broker core data locks immediately after Accepted / Rejected / Converted!
        if (!lead.CanBrokerEditCoreFields())
        {
            db.AddAuditEntry(clock, new AuditEntry(
                "SECURITY_LEAD_EDIT_LOCKED_BLOCKED",
                nameof(Lead),
                lead.Id.ToString(),
                NewValuesJson: AuditJson.Serialize(new { lead.Status }),
                OperationResult: AuditOperationResult.Denied));
            await db.SaveChangesAsync(ct);
            return Error.Conflict("LEAD_CORE_LOCKED", "Core lead data is locked after developer acceptance. You may still add follow-up notes.");
        }

        var now = clock.UtcNow;
        var prevStatus = lead.Status;
        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? "Broker";

        lead.UpdateCoreByBroker(request.CustomerFullName, request.CustomerPhone, request.CustomerEmail, request.CustomerBudget, request.LeadSource, now);
        var (protectionDays, responseHours) = await protection.GetRulesAsync(lead.DeveloperTenantId, ct);
        var taken = await protection.TakeAsync(lead, protectionDays, ct);
        if (taken.IsFailure) return taken.Error;
        if (prevStatus == LeadStatus.UpdateRequested) lead.ExpectAnswerWithin(responseHours, now);
        db.LeadHistory.Add(LeadHistory.Create(
            lead.Id, lead.DeveloperTenantId, lead.BrokerageTenantId, userId, actorName, CompanyType.Brokerage,
            "LEAD_UPDATED_BY_BROKER", prevStatus, lead.Status,
            $"{actorName} updated customer details for {lead.ReferenceCode}.", now));

        db.AddAuditEntry(clock, new AuditEntry("LEAD_UPDATED_BY_BROKER", nameof(Lead), lead.Id.ToString()));

        db.AddOutboxEvent(new CrmNotificationOutboxDomainEvent(new CrmNotificationOutboxPayload(
            Guid.CreateVersion7(), now, CrmNotificationKind.LeadUpdated,
            lead.DeveloperTenantId, lead.BrokerageTenantId,
            TargetUserId: lead.AssignedEmployeeUserId,
            TargetTenantId: lead.DeveloperTenantId,
            NotifyDeveloperLeadTeam: !lead.AssignedEmployeeUserId.HasValue,
            IsHighPriority: false,
            TitleEn: $"Lead {lead.ReferenceCode} updated by {lead.BrokerageName}",
            TitleAr: $"تحديث بيانات العميل {lead.ReferenceCode} من {lead.BrokerageName}",
            BodyEn: $"{actorName} updated lead details for {lead.CustomerFullName}.",
            BodyAr: $"قام {actorName} بتحديث بيانات العميل {lead.CustomerFullName}.",
            DeepLink: $"/portal/crm/leads/{lead.Id}",
            EntityType: nameof(Lead), EntityId: lead.Id)), lead.DeveloperTenantId);

        await db.SaveChangesAsync(ct);
        return Result<LeadSummaryDto>.Success(ToSummary(lead));
    }

    public async Task<Result<LeadSummaryDto>> UpdateLeadByDeveloperAsync(Guid leadId, UpdateLeadByDeveloperRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developer employees can edit leads.");
        }

        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == leadId && l.DeveloperTenantId == tenantId, ct);
        if (lead is null) return Error.NotFound("LEAD_NOT_FOUND", "Lead not found.");

        Guid? unitId = lead.UnitId;
        string? unitCode = lead.UnitCode;
        if (request.UnitId.HasValue && request.UnitId != lead.UnitId)
        {
            var unit = await catalogWriter.GetDeveloperUnitAsync(tenantId, request.UnitId.Value, ct);
            if (unit.IsFailure || unit.Value!.ProjectId != lead.ProjectId)
            {
                return Error.NotFound("UNIT_NOT_FOUND", "Unit does not belong to the lead's project.");
            }
            unitId = unit.Value.UnitId;
            unitCode = unit.Value.UnitCode;
        }

        var now = clock.UtcNow;
        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? "Developer";

        lead.UpdateByDeveloper(request.CustomerFullName, request.CustomerPhone, request.CustomerEmail, request.CustomerBudget, request.LeadSource, unitId, unitCode, now);
        if (lead.Status is not (LeadStatus.Rejected or LeadStatus.Archived))
        {
            var (protectionDays, _) = await protection.GetRulesAsync(tenantId, ct);
            var taken = await protection.TakeAsync(lead, protectionDays, ct);
            if (taken.IsFailure) return taken.Error;
        }

        db.LeadHistory.Add(LeadHistory.Create(
            lead.Id, lead.DeveloperTenantId, lead.BrokerageTenantId, userId, actorName, CompanyType.Developer,
            "LEAD_UPDATED_BY_DEVELOPER", lead.Status, lead.Status,
            $"{actorName} updated lead record {lead.ReferenceCode}.", now));
        db.AddAuditEntry(clock, new AuditEntry("LEAD_UPDATED_BY_DEVELOPER", nameof(Lead), lead.Id.ToString()));

        await db.SaveChangesAsync(ct);
        return Result<LeadSummaryDto>.Success(ToSummary(lead));
    }

    public async Task<Result<LeadSummaryDto>> ReviewLeadAsync(Guid leadId, ReviewLeadRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can approve, reject, or request updates on a lead.");
        }

        var requiredPerm = request.Decision switch
        {
            LeadReviewDecision.Accept => P.Leads.Approve,
            LeadReviewDecision.Reject => P.Leads.Reject,
            LeadReviewDecision.RequestUpdate => P.Leads.RequestUpdate,
            _ => P.Leads.Edit
        };

        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(userId, tenantId, tenantContext.ActorType, companyType, ct);
        if (effective is null || !effective.Permissions.Contains(requiredPerm))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{requiredPerm}'.");
        }

        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == leadId && l.DeveloperTenantId == tenantId, ct);
        if (lead is null) return Error.NotFound("LEAD_NOT_FOUND", "Lead not found.");

        if (lead.Status is LeadStatus.Converted or LeadStatus.Archived)
        {
            return Error.Conflict("LEAD_ALREADY_FINALIZED", "This lead is already converted or archived.");
        }

        var now = clock.UtcNow;
        var prev = lead.Status;
        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? "Developer";

        CrmNotificationKind notifKind;
        string titleEn, titleAr, bodyEn, bodyAr, summary;
        switch (request.Decision)
        {
            case LeadReviewDecision.Accept:
                // A client who was refused before may belong to another company by now.
                var (protectionDays, _) = await protection.GetRulesAsync(tenantId, ct);
                var taken = await protection.TakeAsync(lead, protectionDays, ct);
                if (taken.IsFailure) return taken.Error;
                lead.Accept(now);
                notifKind = CrmNotificationKind.LeadAccepted;
                titleEn = $"Lead {lead.ReferenceCode} accepted by {lead.DeveloperName}";
                titleAr = $"تم قبول العميل {lead.ReferenceCode} من {lead.DeveloperName}";
                bodyEn = $"{lead.CustomerFullName} ({lead.ProjectName}) was accepted. Core customer fields are now locked.";
                bodyAr = $"تم قبول العميل {lead.CustomerFullName} على مشروع {lead.ProjectName}.";
                summary = $"{actorName} accepted CIL {lead.ReferenceCode}.";
                break;
            case LeadReviewDecision.Reject:
                await protection.ReleaseAsync(lead, ct);
                lead.Reject(request.ReasonOrMessage!, now);
                notifKind = CrmNotificationKind.LeadRejected;
                titleEn = $"Lead {lead.ReferenceCode} rejected by {lead.DeveloperName}";
                titleAr = $"تم رفض العميل {lead.ReferenceCode} من {lead.DeveloperName}";
                bodyEn = $"Reason: {request.ReasonOrMessage!.Trim()}";
                bodyAr = $"السبب: {request.ReasonOrMessage!.Trim()}";
                summary = $"{actorName} rejected CIL {lead.ReferenceCode}: {request.ReasonOrMessage!.Trim()}";
                break;
            case LeadReviewDecision.RequestUpdate:
                lead.RequestUpdate(request.ReasonOrMessage!, now);
                notifKind = CrmNotificationKind.LeadUpdated;
                titleEn = $"Update requested on Lead {lead.ReferenceCode}";
                titleAr = $"مطلوب تحديث بيانات العميل {lead.ReferenceCode}";
                bodyEn = request.ReasonOrMessage!.Trim();
                bodyAr = request.ReasonOrMessage!.Trim();
                summary = $"{actorName} requested update: {request.ReasonOrMessage!.Trim()}";
                break;
            default:
                lead.MarkUnderReview(now);
                notifKind = CrmNotificationKind.LeadUpdated;
                titleEn = $"Lead {lead.ReferenceCode} is under review";
                titleAr = $"العميل {lead.ReferenceCode} قيد المراجعة";
                bodyEn = $"{lead.DeveloperName} started reviewing {lead.CustomerFullName}.";
                bodyAr = $"بدأت {lead.DeveloperName} مراجعة بيانات العميل {lead.CustomerFullName}.";
                summary = $"{actorName} moved {lead.ReferenceCode} to Under Review.";
                break;
        }

        db.LeadHistory.Add(LeadHistory.Create(
            lead.Id, lead.DeveloperTenantId, lead.BrokerageTenantId, userId, actorName, CompanyType.Developer,
            $"LEAD_{request.Decision.ToString().ToUpperInvariant()}", prev, lead.Status, summary, now));

        db.AddAuditEntry(clock, new AuditEntry(
            $"LEAD_{request.Decision.ToString().ToUpperInvariant()}",
            nameof(Lead),
            lead.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { Status = prev }),
            NewValuesJson: AuditJson.Serialize(new { lead.Status, request.ReasonOrMessage })));

        db.AddOutboxEvent(new CrmNotificationOutboxDomainEvent(new CrmNotificationOutboxPayload(
            Guid.CreateVersion7(), now, notifKind,
            lead.DeveloperTenantId, lead.BrokerageTenantId,
            TargetUserId: lead.BrokerUserId, TargetTenantId: lead.BrokerageTenantId,
            NotifyDeveloperLeadTeam: false, IsHighPriority: request.Decision is LeadReviewDecision.Accept or LeadReviewDecision.Reject,
            TitleEn: titleEn, TitleAr: titleAr, BodyEn: bodyEn, BodyAr: bodyAr,
            DeepLink: $"/portal/pipeline?leadId={lead.Id}",
            EntityType: nameof(Lead), EntityId: lead.Id)), tenantId);

        await db.SaveChangesAsync(ct);
        return Result<LeadSummaryDto>.Success(ToSummary(lead));
    }

    public async Task<Result<LeadSummaryDto>> AssignEmployeeAsync(Guid leadId, AssignEmployeeRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only developers can assign employees to leads.");
        }

        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == leadId && l.DeveloperTenantId == tenantId, ct);
        if (lead is null) return Error.NotFound("LEAD_NOT_FOUND", "Lead not found.");

        var (exists, assigneeName) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, request.EmployeeUserId, ct);
        if (!exists || assigneeName is null)
        {
            return Error.NotFound("EMPLOYEE_NOT_FOUND", "Target employee is not an active member of your company.");
        }

        var now = clock.UtcNow;
        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? "Developer";

        lead.AssignEmployee(request.EmployeeUserId, assigneeName, now);
        db.LeadHistory.Add(LeadHistory.Create(
            lead.Id, lead.DeveloperTenantId, lead.BrokerageTenantId, userId, actorName, CompanyType.Developer,
            "LEAD_ASSIGNED", lead.Status, lead.Status, $"Assigned to {assigneeName}.", now));
        db.AddAuditEntry(clock, new AuditEntry("LEAD_ASSIGNED", nameof(Lead), lead.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { request.EmployeeUserId, assigneeName })));

        await db.SaveChangesAsync(ct);
        return Result<LeadSummaryDto>.Success(ToSummary(lead));
    }

    public async Task<Result<CrmNoteDto>> AddNoteAsync(Guid leadId, AddCrmNoteRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        if (request.IsInternal && companyType != CompanyType.Developer)
        {
            return Error.Forbidden("INTERNAL_NOTES_DEVELOPER_ONLY", "Only developer employees can add internal notes.");
        }

        if (request.IsInternal)
        {
            var eff = await permissionEvaluator.GetEffectivePermissionsAsync(userId, tenantId, tenantContext.ActorType, companyType, ct);
            if (eff is null || !eff.Permissions.Contains(P.Leads.InternalNotesManage))
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", "Missing leads.internal_notes.manage permission.");
            }
        }

        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == leadId, ct);
        if (lead is null) return Error.NotFound("LEAD_NOT_FOUND", "Lead not found.");

        if (companyType == CompanyType.Brokerage && !await HasBrokerScopeAccessAsync(tenantId, userId, lead.BrokerUserId, ct))
        {
            return Error.Forbidden("DATA_SCOPE_FORBIDDEN", "Lead is outside your authorized team scope.");
        }

        var now = clock.UtcNow;
        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? (companyType == CompanyType.Developer ? "Developer" : "Broker");

        var note = LeadNote.Create(
            lead.Id, lead.DeveloperTenantId, lead.BrokerageTenantId, userId, actorName, companyType,
            request.Content, request.IsInternal, now);
        db.LeadNotes.Add(note);
        lead.RecordNotePreview(request.Content, request.IsInternal, now);

        if (!request.IsInternal)
        {
            db.LeadHistory.Add(LeadHistory.Create(
                lead.Id, lead.DeveloperTenantId, lead.BrokerageTenantId, userId, actorName, companyType,
                "NOTE_ADDED", lead.Status, lead.Status, $"{actorName} added a note.", now));

            var targetUser = companyType == CompanyType.Developer ? lead.BrokerUserId : lead.AssignedEmployeeUserId;
            var targetTenant = companyType == CompanyType.Developer ? lead.BrokerageTenantId : lead.DeveloperTenantId;
            db.AddOutboxEvent(new CrmNotificationOutboxDomainEvent(new CrmNotificationOutboxPayload(
                Guid.CreateVersion7(), now, CrmNotificationKind.LeadUpdated,
                lead.DeveloperTenantId, lead.BrokerageTenantId,
                TargetUserId: targetUser, TargetTenantId: targetTenant,
                NotifyDeveloperLeadTeam: companyType == CompanyType.Brokerage && !lead.AssignedEmployeeUserId.HasValue,
                IsHighPriority: false,
                TitleEn: $"New note on Lead {lead.ReferenceCode}",
                TitleAr: $"ملاحظة جديدة على العميل {lead.ReferenceCode}",
                BodyEn: $"{actorName}: {Truncate(request.Content.Trim(), 140)}",
                BodyAr: $"{actorName}: {Truncate(request.Content.Trim(), 140)}",
                DeepLink: companyType == CompanyType.Developer ? $"/portal/pipeline?leadId={lead.Id}" : $"/portal/crm/leads/{lead.Id}",
                EntityType: nameof(Lead), EntityId: lead.Id)), tenantId);
        }

        await db.SaveChangesAsync(ct);

        return Result<CrmNoteDto>.Success(new CrmNoteDto(
            note.Id, note.AuthorUserId, note.AuthorDisplayName, note.AuthorCompanyType,
            note.Content, note.IsInternal, note.CreatedAtUtc));
    }

    public async Task<Result> ArchiveLeadAsync(Guid leadId, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Result.Failure(Error.Forbidden("DEVELOPER_ONLY", "Only developers can archive leads."));
        }

        var lead = await db.Leads.FirstOrDefaultAsync(l => l.Id == leadId && l.DeveloperTenantId == tenantId, ct);
        if (lead is null) return Result.Failure(Error.NotFound("LEAD_NOT_FOUND", "Lead not found."));

        var now = clock.UtcNow;
        var prev = lead.Status;
        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        await protection.ReleaseAsync(lead, ct);
        lead.Archive(now);
        db.LeadHistory.Add(LeadHistory.Create(
            lead.Id, lead.DeveloperTenantId, lead.BrokerageTenantId, userId, actorNameRaw ?? "Developer",
            CompanyType.Developer, "LEAD_ARCHIVED", prev, LeadStatus.Archived, $"Archived {lead.ReferenceCode}.", now));
        db.AddAuditEntry(clock, new AuditEntry("LEAD_ARCHIVED", nameof(Lead), lead.Id.ToString()));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    internal async Task<IQueryable<Lead>?> BuildScopedLeadsQueryAsync(Guid tenantId, Guid userId, CompanyType companyType, CancellationToken ct)
    {
        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(userId, tenantId, tenantContext.ActorType, companyType, ct);
        if (effective is null) return null;

        if (companyType == CompanyType.Developer)
        {
            if (!effective.Permissions.Contains(P.Leads.View)) return null;
            var query = db.Leads.AsNoTracking().Where(l => l.DeveloperTenantId == tenantId && l.Status != LeadStatus.Archived);
            if (effective.DataScope == DataScope.Own)
            {
                query = query.Where(l => l.AssignedEmployeeUserId == userId || l.AssignedEmployeeUserId == null);
            }
            return query;
        }

        if (companyType == CompanyType.Brokerage)
        {
            if (!effective.Permissions.Contains(P.Pipeline.LeadsView)) return null;
            var query = db.Leads.AsNoTracking().Where(l => l.BrokerageTenantId == tenantId && l.Status != LeadStatus.Archived);
            if (effective.DataScope == DataScope.Own)
            {
                return query.Where(l => l.BrokerUserId == userId);
            }
            if (effective.DataScope == DataScope.Team)
            {
                var members = await teamScopeReader.GetScopedMembersAsync(tenantId, userId, DataScope.Team, effective.TeamId, ct);
                var ids = members.Select(m => m.UserId).ToHashSet();
                ids.Add(userId);
                return query.Where(l => ids.Contains(l.BrokerUserId));
            }
            return query;
        }

        return null;
    }

    private async Task<bool> HasBrokerScopeAccessAsync(Guid tenantId, Guid userId, Guid leadBrokerUserId, CancellationToken ct)
    {
        if (leadBrokerUserId == userId) return true;
        var eff = await permissionEvaluator.GetEffectivePermissionsAsync(userId, tenantId, tenantContext.ActorType, CompanyType.Brokerage, ct);
        if (eff is null) return false;
        if (eff.DataScope == DataScope.Company) return true;
        if (eff.DataScope == DataScope.Team)
        {
            var members = await teamScopeReader.GetScopedMembersAsync(tenantId, userId, DataScope.Team, eff.TeamId, ct);
            return members.Any(m => m.UserId == leadBrokerUserId);
        }
        return false;
    }

    internal static async Task<PagedResult<LeadSummaryDto>> ReadPageAsync(IQueryable<Lead> query, LeadFilter filter, CancellationToken ct)
    {
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize <= 0 ? 25 : filter.PageSize, 1, MaxPageSize);
        var items = await query
            .OrderByDescending(l => l.SubmittedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(l => ToSummary(l))
            .ToListAsync(ct);
        // A page that is not full is the last one, so its size gives the total without searching every lead a second time.
        var total = items.Count < pageSize && (items.Count > 0 || page == 1)
            ? (page - 1) * pageSize + items.Count
            : await query.CountAsync(ct);
        return new PagedResult<LeadSummaryDto>(items, total, page, pageSize);
    }

    internal static IQueryable<Lead> ApplyLeadFilter(IQueryable<Lead> query, LeadFilter filter)
    {
        if (filter.DeveloperId.HasValue) query = query.Where(l => l.DeveloperTenantId == filter.DeveloperId.Value);
        if (filter.BrokerageId.HasValue) query = query.Where(l => l.BrokerageTenantId == filter.BrokerageId.Value);
        if (filter.ProjectId.HasValue) query = query.Where(l => l.ProjectId == filter.ProjectId.Value);
        if (filter.UnitId.HasValue) query = query.Where(l => l.UnitId == filter.UnitId.Value);
        if (filter.Status.HasValue) query = query.Where(l => l.Status == filter.Status.Value);
        if (filter.AssignedEmployeeId.HasValue) query = query.Where(l => l.AssignedEmployeeUserId == filter.AssignedEmployeeId.Value);
        if (filter.SubmittedFromUtc.HasValue) query = query.Where(l => l.SubmittedAtUtc >= filter.SubmittedFromUtc.Value);
        if (filter.SubmittedToUtc.HasValue) query = query.Where(l => l.SubmittedAtUtc <= filter.SubmittedToUtc.Value);
        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var term = filter.Search.Trim();
            query = query.Where(l =>
                l.ReferenceCode.Contains(term)
                || l.CustomerFullName.Contains(term)
                || l.CustomerPhone.Contains(term)
                || l.ProjectName.Contains(term)
                || l.DeveloperName.Contains(term)
                || l.BrokerageName.Contains(term));
        }
        return query;
    }

    internal static LeadSummaryDto ToSummary(Lead l) => new(
        l.Id, l.ReferenceCode, l.DeveloperTenantId, l.DeveloperName,
        l.BrokerageTenantId, l.BrokerageName, l.BrokerUserId, l.BrokerDisplayName,
        l.ProjectId, l.ProjectName, l.UnitId, l.UnitCode,
        l.CustomerFullName, l.CustomerPhone, l.CustomerEmail, l.CustomerBudget, l.CurrencyCode, l.LeadSource,
        l.SubmittedAtUtc, l.Status, l.CanBrokerEditCoreFields(),
        l.RejectionReason, l.UpdateRequestMessage,
        l.AssignedEmployeeUserId, l.AssignedEmployeeDisplayName, l.ConvertedDealId,
        l.LastNotePreview, l.LastActivityAtUtc, l.RowVersion, l.ProtectedUntilUtc, l.ResponseDueAtUtc);

    internal static string GenerateReference(string prefix, DateTime utcNow)
    {
        var suffix = Convert.ToHexString(RandomNumberGenerator.GetBytes(3));
        return $"{prefix}-{utcNow:yyyyMMdd}-{suffix}";
    }

    private static string Truncate(string value, int maxLen) => value.Length <= maxLen ? value : value[..maxLen] + "...";
}

internal sealed class CrmNotificationOutboxDomainEvent(CrmNotificationOutboxPayload payload) : IDomainEvent
{
    public Guid EventId => payload.EventId;
    public DateTime OccurredAtUtc => payload.OccurredAtUtc;
    public string EventType => CrmOutboxEventTypes.CrmNotificationDispatch;
    public CrmNotificationOutboxPayload Payload => payload;
}

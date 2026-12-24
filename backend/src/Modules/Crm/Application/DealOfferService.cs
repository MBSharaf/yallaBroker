using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Crm.Application;

public interface IDealOfferService
{
    Task<Result<DealDetailDto>> OfferAsync(OfferDealRequest request, CancellationToken ct = default);
}

internal static class DealRules
{
    public static readonly Error AlreadyOpen = Error.Conflict("DEAL_ALREADY_OPEN", "This client already has an open deal.");

    public static Expression<Func<Deal, bool>> IsOpenFor(Guid leadId)
        => deal => deal.LeadId == leadId && deal.Status != DealStatus.Lost && deal.Status != DealStatus.Rejected;

    /// <summary>The developer said yes to the deal: it is past the first look and it was not refused.</summary>
    public static bool IsAgreed(DealStatus status)
        => status is not (DealStatus.NewLead or DealStatus.UnderReview or DealStatus.Lost or DealStatus.Rejected);

    /// <summary>The index refuses the second of two deals for one client that arrive at the same moment.</summary>
    public static bool IsSecondOpenDeal(DbUpdateException exception)
        => exception.InnerException?.Message.Contains("UQ_Deals_OpenPerLead", StringComparison.Ordinal) == true
            || exception.InnerException?.Message.Contains("Deals.LeadId", StringComparison.Ordinal) == true;
}

/// <summary>A broker offers a deal for a client they registered, and the developer answers it within <see cref="Deal.ResponseDays"/> days.</summary>
public sealed class DealOfferService(
    CrmDbContext db,
    IDealService deals,
    IMarketplaceCatalogReader catalog,
    ICrmAudienceReader people,
    BrokerScope scope,
    ITenantContext caller,
    IDateTimeProvider clock) : IDealOfferService
{
    private static readonly Error LeadNotFound = Error.NotFound("LEAD_NOT_FOUND", "Lead not found.");

    public async Task<Result<DealDetailDto>> OfferAsync(OfferDealRequest request, CancellationToken ct = default)
    {
        if (!caller.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only a brokerage can offer a deal to a developer.");
        }

        var lead = await db.Leads.AsNoTracking().FirstOrDefaultAsync(l => l.Id == request.LeadId && l.BrokerageTenantId == tenantId, ct);
        if (lead is null || !await scope.CanReachAsync(tenantId, userId, lead.BrokerUserId, ct))
        {
            return LeadNotFound;
        }

        if (await db.Deals.AnyAsync(DealRules.IsOpenFor(lead.Id), ct))
        {
            return DealRules.AlreadyOpen;
        }

        if (lead.Status is LeadStatus.Rejected or LeadStatus.Archived or LeadStatus.Converted)
        {
            return Error.Conflict("LEAD_NOT_CONVERTIBLE", "This client is closed. Register them again to offer a deal.");
        }

        var unit = await FindUnitAsync(request.UnitId ?? lead.UnitId, lead.ProjectId, tenantId, ct);
        if (unit.IsFailure)
        {
            return unit.Error;
        }

        var (_, name) = await people.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var deal = Open(lead, unit.Value.Card, request, clock.UtcNow);
        Record(deal, request.Note, userId, name ?? "Broker", clock.UtcNow);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (DealRules.IsSecondOpenDeal(ex))
        {
            return DealRules.AlreadyOpen;
        }

        return await deals.GetDealDetailAsync(deal.Id, ct);
    }

    private sealed record ChosenUnit(MarketplaceUnitCard? Card);

    private async Task<Result<ChosenUnit>> FindUnitAsync(Guid? unitId, Guid projectId, Guid tenantId, CancellationToken ct)
    {
        if (unitId is not { } id)
        {
            return new ChosenUnit(null);
        }

        var unit = (await catalog.GetUnitDetailAsync(id, ct))?.Summary;
        if (unit is null || unit.ProjectId != projectId)
        {
            return Error.NotFound("UNIT_NOT_FOUND", "Unit not found.");
        }

        // A unit that is reserved for this very brokerage is still theirs to offer.
        var isFree = unit.Status == UnitHoldService.UnitAvailable
            || await db.UnitHolds.AnyAsync(h => h.UnitId == id && h.BrokerageTenantId == tenantId && h.Status == UnitHoldStatus.Active, ct);
        return isFree ? new ChosenUnit(unit) : Error.Conflict("UNIT_ALREADY_LOCKED", "This unit is no longer available.");
    }

    private Deal Open(Lead lead, MarketplaceUnitCard? unit, OfferDealRequest request, DateTime now)
    {
        var deal = Deal.Create(
            LeadService.GenerateReference("DEAL", now), lead.Id, lead.ReferenceCode,
            lead.DeveloperTenantId, lead.DeveloperName, lead.BrokerageTenantId, lead.BrokerageName, lead.BrokerUserId, lead.BrokerDisplayName,
            lead.ProjectId, lead.ProjectName, unit?.Id, unit?.Code, lead.CustomerFullName, lead.CustomerPhone,
            request.DealValue > 0m ? request.DealValue : unit?.Price ?? lead.CustomerBudget ?? 0m, unit?.CurrencyCode ?? lead.CurrencyCode,
            disclosedCommissionNote: null, DealStatus.NewLead, lead.AssignedEmployeeUserId, lead.AssignedEmployeeDisplayName, now);
        deal.ExpectAnswer(now);
        return deal;
    }

    private void Record(Deal deal, string? note, Guid userId, string name, DateTime now)
    {
        db.Deals.Add(deal);
        db.DealHistory.Add(DealHistory.Create(
            deal.Id, deal.DeveloperTenantId, deal.BrokerageTenantId, userId, name, CompanyType.Brokerage,
            "DEAL_OFFERED", null, deal.Status, $"{name} offered Deal {deal.DealReference} for CIL {deal.LeadReferenceCode}.", now));
        if (!string.IsNullOrWhiteSpace(note))
        {
            db.DealNotes.Add(DealNote.Create(deal.Id, deal.DeveloperTenantId, deal.BrokerageTenantId, userId, name, CompanyType.Brokerage, note, isInternal: false, now));
            deal.RecordNotePreview(note, isInternal: false, now);
        }

        db.ActivityLogs.Add(ActivityLog.Create(
            deal.BrokerageTenantId, userId, caller.ActorType, "DEAL_OFFERED", nameof(Deal), deal.Id.ToString(), $"Offered Deal {deal.DealReference} ({deal.ProjectName}).", now));
        db.AddAuditEntry(clock, new AuditEntry("DEAL_OFFERED", nameof(Deal), deal.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { deal.DealReference, deal.LeadReferenceCode, deal.DealValue, deal.UnitCode })));

        var (unitEn, unitAr) = deal.UnitCode is null ? (string.Empty, string.Empty) : ($", unit {deal.UnitCode}", $"، وحدة {deal.UnitCode}");
        db.AddOutboxEvent(new CrmNotificationOutboxDomainEvent(new CrmNotificationOutboxPayload(
            Guid.CreateVersion7(), now, CrmNotificationKind.NewActivity, deal.DeveloperTenantId, deal.BrokerageTenantId,
            TargetUserId: null, TargetTenantId: deal.DeveloperTenantId, NotifyDeveloperLeadTeam: true, IsHighPriority: true,
            TitleEn: $"New deal {deal.DealReference} from {deal.BrokerageName}",
            TitleAr: $"صفقة جديدة {deal.DealReference} من {deal.BrokerageName}",
            BodyEn: $"{name} offers a deal for {deal.CustomerFullName} ({deal.ProjectName}{unitEn}). Answer within {Deal.ResponseDays} days.",
            BodyAr: $"{name} قدّم صفقة للعميل {deal.CustomerFullName} ({deal.ProjectName}{unitAr}). الرد خلال {Deal.ResponseDays} أيام.",
            DeepLink: $"/portal/crm/deals/{deal.Id}", EntityType: nameof(Deal), EntityId: deal.Id)), deal.DeveloperTenantId);
    }
}

/// <summary>Puts the unit of a deal that stopped back on sale, unless something else keeps it.</summary>
public sealed class DealUnitLock(CrmDbContext db, ICatalogUnitLifecycleWriter catalogWriter)
{
    public async Task FreeAsync(Deal deal, CancellationToken ct)
    {
        if (deal.UnitId is not { } unitId
            || await db.Deals.AnyAsync(d => d.Id != deal.Id && d.UnitId == unitId && (d.Status == DealStatus.Reserved || d.Status == DealStatus.Contracted), ct)
            || await db.UnitHolds.AnyAsync(h => h.UnitId == unitId && h.Status == UnitHoldStatus.Active, ct))
        {
            return;
        }

        await catalogWriter.SyncUnitStatusForDealAsync(
            deal.DeveloperTenantId, unitId, UnitHoldService.UnitAvailable, allowFromReserved: true, null, deal.DealReference, ct);
    }
}

using Microsoft.EntityFrameworkCore;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Crm.Application;

public sealed record RequestUnitHoldRequest(Guid UnitId, int Hours, Guid? LeadId = null, string? Note = null);

public sealed record DecideUnitHoldRequest(bool Approve, string? Reason = null);

public sealed record UnitHoldDto(
    Guid Id, string DeveloperName, Guid BrokerageTenantId, string BrokerageName, string RequestedByName, Guid ProjectId, string ProjectName,
    Guid UnitId, string UnitCode, Guid? LeadId, string? CustomerFullName, int Hours, string? Note, UnitHoldStatus Status,
    string? DecisionReason, string? DecidedByName, DateTime RequestedAtUtc, DateTime? EndsAtUtc);

public interface IUnitHoldService
{
    Task<Result<IReadOnlyList<UnitHoldDto>>> ListAsync(bool openOnly, CancellationToken ct = default);
    Task<Result<UnitHoldDto>> RequestAsync(RequestUnitHoldRequest request, CancellationToken ct = default);
    Task<Result<UnitHoldDto>> DecideAsync(Guid holdId, DecideUnitHoldRequest request, CancellationToken ct = default);
    Task<Result<UnitHoldDto>> ReleaseAsync(Guid holdId, CancellationToken ct = default);
}

/// <summary>Lets a deal of the same brokerage take over the unit that a hold keeps.</summary>
public sealed class UnitHoldLocks(CrmDbContext db, IDateTimeProvider clock)
{
    /// <returns>Whether a hold kept the unit for this brokerage. The caller saves the hold together with the deal.</returns>
    public async Task<bool> TurnIntoDealAsync(Guid unitId, Guid brokerageTenantId, CancellationToken ct)
    {
        var hold = await db.UnitHolds.FirstOrDefaultAsync(
            h => h.UnitId == unitId && h.BrokerageTenantId == brokerageTenantId && h.Status == UnitHoldStatus.Active, ct);
        hold?.TurnIntoDeal(clock.UtcNow);
        return hold is not null;
    }
}

public sealed class UnitHoldService(
    CrmDbContext db,
    ICatalogUnitLifecycleWriter catalogWriter,
    IMarketplaceCatalogReader catalogReader,
    IBrokerageCompanyReader brokerageReader,
    ICrmAudienceReader crmAudience,
    BrokerScope scope,
    TenantContext tenantContext,
    IDateTimeProvider clock) : IUnitHoldService
{
    internal const byte UnitAvailable = 1;
    private const byte UnitReserved = 2;
    private const int MaxListed = 100;

    private static readonly Error NotFound = Error.NotFound("UNIT_HOLD_NOT_FOUND", "Hold request not found.");
    private static readonly Error AlreadyDecided = Error.Conflict("UNIT_HOLD_CLOSED", "This hold request was already answered or ended.");
    private static readonly Error AlreadyOpen = Error.Conflict("UNIT_HOLD_ALREADY_OPEN", "Your company already has an open request on this unit.");

    public async Task<Result<IReadOnlyList<UnitHoldDto>>> ListAsync(bool openOnly, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        var query = db.UnitHolds.AsNoTracking();
        if (companyType == CompanyType.Brokerage && await scope.ReachableEmployeesAsync(tenantId, userId, ct) is { } employees)
        {
            query = query.Where(h => employees.Contains(h.RequestedByUserId));
        }

        if (openOnly)
        {
            query = query.Where(h => h.Status == UnitHoldStatus.Requested || h.Status == UnitHoldStatus.Active);
        }

        var items = await query.OrderBy(h => h.Status == UnitHoldStatus.Requested ? 0 : h.Status == UnitHoldStatus.Active ? 1 : 2)
            .ThenByDescending(h => h.CreatedAtUtc)
            .Take(MaxListed).Select(h => ToDto(h)).ToListAsync(ct);
        return Result<IReadOnlyList<UnitHoldDto>>.Success(items);
    }

    public async Task<Result<UnitHoldDto>> RequestAsync(RequestUnitHoldRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only a brokerage can ask a developer to hold a unit.");
        }

        var unit = await catalogReader.GetUnitDetailAsync(request.UnitId, ct);
        if (unit is null)
        {
            return Error.NotFound("UNIT_NOT_FOUND", "Unit not found.");
        }

        if (unit.Summary.Status != UnitAvailable)
        {
            return Error.Conflict("UNIT_ALREADY_LOCKED", "This unit is no longer available.");
        }

        Lead? lead = null;
        if (request.LeadId is { } leadId)
        {
            lead = await db.Leads.AsNoTracking().FirstOrDefaultAsync(l => l.Id == leadId && l.ProjectId == unit.Summary.ProjectId, ct);
            if (lead is null)
            {
                return Error.NotFound("LEAD_NOT_FOUND", "Choose a client who is registered on this project.");
            }
        }

        var brokerage = await brokerageReader.GetBrokerageIdentityAsync(tenantId, ct);
        var (_, name) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var hold = UnitHold.Request(
            (unit.Summary.DeveloperId, unit.Summary.DeveloperName), (tenantId, brokerage?.Name ?? "Brokerage"), (userId, name ?? "Broker"),
            (unit.Summary.ProjectId, unit.Summary.ProjectName), (unit.Summary.Id, unit.Summary.Code),
            lead?.Id, lead?.CustomerFullName, request.Hours, request.Note, clock.UtcNow);
        db.UnitHolds.Add(hold);
        Notify(hold, toDeveloper: true,
            $"{hold.BrokerageName} asks to hold unit {hold.UnitCode}", $"{hold.BrokerageName} طلبت حجز الوحدة {hold.UnitCode}",
            $"{hold.RequestedByName} asks for {hold.Hours} hours ({hold.ProjectName}).", $"{hold.RequestedByName} طلب الحجز لمدة {ArabicCount.Hours(hold.Hours)} ({hold.ProjectName}).");
        return await SaveAsync(hold, "UNIT_HOLD_REQUESTED", ct);
    }

    public async Task<Result<UnitHoldDto>> DecideAsync(Guid holdId, DecideUnitHoldRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer can answer a hold request.");
        }

        var hold = await db.UnitHolds.FirstOrDefaultAsync(h => h.Id == holdId && h.DeveloperTenantId == tenantId, ct);
        if (hold is null)
        {
            return NotFound;
        }

        if (hold.Status != UnitHoldStatus.Requested)
        {
            return AlreadyDecided;
        }

        var (_, name) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var decider = name ?? "Developer";
        if (request.Approve)
        {
            var locked = await catalogWriter.SyncUnitStatusForDealAsync(tenantId, hold.UnitId, UnitReserved, allowFromReserved: false, null, ReferenceOf(hold), ct);
            if (locked.IsFailure)
            {
                return locked.Error;
            }

            hold.Approve(decider, clock.UtcNow);
            Notify(hold, toDeveloper: false,
                $"Unit {hold.UnitCode} is held for you", $"الوحدة {hold.UnitCode} اتحجزت ليك",
                $"{hold.DeveloperName} holds it for {hold.Hours} hours.", $"{hold.DeveloperName} حجزتها ليك لمدة {ArabicCount.Hours(hold.Hours)}.");
        }
        else
        {
            hold.Refuse(decider, request.Reason!, clock.UtcNow);
            Notify(hold, toDeveloper: false,
                $"Hold request for unit {hold.UnitCode} was refused", $"طلب حجز الوحدة {hold.UnitCode} اترفض",
                $"Reason: {hold.DecisionReason}", $"السبب: {hold.DecisionReason}");
        }

        return await SaveAsync(hold, request.Approve ? "UNIT_HOLD_APPROVED" : "UNIT_HOLD_REFUSED", ct);
    }

    /// <summary>Either side gives up the hold. The unit goes back on sale if it was held.</summary>
    public async Task<Result<UnitHoldDto>> ReleaseAsync(Guid holdId, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        var hold = await db.UnitHolds.FirstOrDefaultAsync(h => h.Id == holdId, ct);
        if (hold is null || (companyType == CompanyType.Brokerage && !await scope.CanReachAsync(tenantId, userId, hold.RequestedByUserId, ct)))
        {
            return NotFound;
        }

        if (hold.Status is not (UnitHoldStatus.Requested or UnitHoldStatus.Active))
        {
            return AlreadyDecided;
        }

        var wasHeld = hold.Status == UnitHoldStatus.Active;
        var (_, name) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        hold.Release(name ?? "-", clock.UtcNow);
        var byDeveloper = tenantId == hold.DeveloperTenantId;
        Notify(hold, toDeveloper: !byDeveloper,
            $"Hold on unit {hold.UnitCode} was cancelled", $"حجز الوحدة {hold.UnitCode} اتلغى",
            $"By {(byDeveloper ? hold.DeveloperName : hold.BrokerageName)}.", $"من {(byDeveloper ? hold.DeveloperName : hold.BrokerageName)}.");
        var saved = await SaveAsync(hold, "UNIT_HOLD_RELEASED", ct);
        if (saved.IsSuccess && wasHeld)
        {
            // The unit belongs to the developer, so a brokerage that gives up its hold cannot change it under its own name.
            using (tenantContext.BeginTemporarySystemBypass())
            {
                await FreeUnitAsync(catalogWriter, hold, ct);
            }
        }

        return saved;
    }

    internal static Task<Result> FreeUnitAsync(ICatalogUnitLifecycleWriter writer, UnitHold hold, CancellationToken ct)
        => writer.SyncUnitStatusForDealAsync(hold.DeveloperTenantId, hold.UnitId, UnitAvailable, allowFromReserved: true, null, ReferenceOf(hold), ct);

    private static string ReferenceOf(UnitHold hold) => $"HOLD-{hold.Id:N}"[..17];

    private async Task<Result<UnitHoldDto>> SaveAsync(UnitHold hold, string action, CancellationToken ct)
    {
        db.AddAuditEntry(clock, new AuditEntry(action, nameof(UnitHold), hold.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { hold.UnitCode, hold.Hours, hold.Status, hold.DecisionReason })));
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return AlreadyDecided;
        }
        catch (DbUpdateException ex) when (ex.InnerException?.Message.Contains("UnitHolds", StringComparison.Ordinal) == true)
        {
            return AlreadyOpen;
        }

        return Result<UnitHoldDto>.Success(ToDto(hold));
    }

    private void Notify(UnitHold hold, bool toDeveloper, string titleEn, string titleAr, string bodyEn, string bodyAr)
        => db.AddOutboxEvent(UnitHoldMessages.For(hold, toDeveloper, titleEn, titleAr, bodyEn, bodyAr, clock.UtcNow), tenantContext.TenantId);

    private static UnitHoldDto ToDto(UnitHold h) => new(
        h.Id, h.DeveloperName, h.BrokerageTenantId, h.BrokerageName, h.RequestedByName, h.ProjectId, h.ProjectName, h.UnitId, h.UnitCode,
        h.LeadId, h.CustomerFullName, h.Hours, h.Note, h.Status, h.DecisionReason, h.DecidedByName, h.CreatedAtUtc, h.EndsAtUtc);
}

internal static class UnitHoldMessages
{
    public static CrmNotificationOutboxDomainEvent For(
        UnitHold hold, bool toDeveloper, string titleEn, string titleAr, string bodyEn, string bodyAr, DateTime now)
        => new(new CrmNotificationOutboxPayload(
            Guid.CreateVersion7(), now, CrmNotificationKind.NewActivity, hold.DeveloperTenantId, hold.BrokerageTenantId,
            TargetUserId: toDeveloper ? null : hold.RequestedByUserId,
            TargetTenantId: toDeveloper ? hold.DeveloperTenantId : hold.BrokerageTenantId,
            NotifyDeveloperLeadTeam: toDeveloper, IsHighPriority: true,
            titleEn, titleAr, bodyEn, bodyAr,
            DeepLink: "/portal/holds", EntityType: nameof(UnitHold), EntityId: hold.Id));
}

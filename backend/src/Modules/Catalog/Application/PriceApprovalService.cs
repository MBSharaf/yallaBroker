using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application;

public sealed record PriceRuleDto(int? MaxDropPercent);
public sealed record AskPriceApprovalRequest(decimal Price, string? Note);
public sealed record DecidePriceApprovalRequest(bool Approve, string? Reason);

public sealed record PriceApprovalDto(
    Guid Id, Guid ProjectId, string ProjectName, Guid UnitId, string UnitCode, decimal CurrentPrice, decimal NewPrice, string CurrencyCode, string? Note,
    string? RequestedByName, DateTime CreatedAtUtc, PriceApprovalStatus Status, string? DecidedByName, DateTime? DecidedAtUtc, string? DecisionReason);

public sealed class PriceRuleValidator : AbstractValidator<PriceRuleDto>
{
    public PriceRuleValidator() => RuleFor(x => x.MaxDropPercent).InclusiveBetween(1, 90);
}

public sealed class AskPriceApprovalValidator : AbstractValidator<AskPriceApprovalRequest>
{
    public AskPriceApprovalValidator()
    {
        RuleFor(x => x.Price).GreaterThan(0).LessThanOrEqualTo(UnitDetailsValidator.MaxPrice);
        RuleFor(x => x.Note).MaximumLength(PriceApproval.MaxTextLength);
    }
}

public sealed class DecidePriceApprovalValidator : AbstractValidator<DecidePriceApprovalRequest>
{
    public DecidePriceApprovalValidator()
    {
        RuleFor(x => x.Reason).MaximumLength(PriceApproval.MaxTextLength);
        RuleFor(x => x.Reason).NotEmpty().When(x => !x.Approve);
    }
}

public interface IPriceApprovalService
{
    Task<PriceRuleDto> RuleAsync(CancellationToken ct = default);
    Task<PriceRuleDto> SaveRuleAsync(PriceRuleDto request, CancellationToken ct = default);
    Task<IReadOnlyList<PriceApprovalDto>> ListAsync(CancellationToken ct = default);
    Task<Result<PriceApprovalDto>> AskAsync(Guid unitId, AskPriceApprovalRequest request, CancellationToken ct = default);
    Task<Result<PriceApprovalDto>> DecideAsync(Guid id, DecidePriceApprovalRequest request, CancellationToken ct = default);
}

public sealed class PriceApprovalService(CatalogDbContext db, ICrmAudienceReader people, ITenantContext tenant, IDateTimeProvider clock) : IPriceApprovalService
{
    private const int MaxListed = 100;
    private const string Page = "/portal/price-approvals";

    public async Task<PriceRuleDto> RuleAsync(CancellationToken ct)
        => new(await db.PriceRules.AsNoTracking().Select(r => r.MaxDropPercent).FirstOrDefaultAsync(ct));

    public async Task<PriceRuleDto> SaveRuleAsync(PriceRuleDto request, CancellationToken ct)
    {
        var rule = await db.PriceRules.FirstOrDefaultAsync(ct);
        if (rule is null)
        {
            rule = PriceRule.For(tenant.TenantId!.Value);
            db.PriceRules.Add(rule);
        }

        var before = rule.MaxDropPercent;
        rule.Set(request.MaxDropPercent);
        db.AddAuditEntry(clock, new AuditEntry("PRICE_LIMIT_CHANGED", nameof(PriceApproval), rule.Id.ToString(),
            AuditJson.Serialize(new { MaxDropPercent = before }), AuditJson.Serialize(new { rule.MaxDropPercent })));
        await db.SaveChangesAsync(ct);
        return new PriceRuleDto(rule.MaxDropPercent);
    }

    public async Task<IReadOnlyList<PriceApprovalDto>> ListAsync(CancellationToken ct)
        => await ToDtosAsync(await db.PriceApprovals.AsNoTracking().Include(a => a.Unit!.Project)
            .OrderBy(a => a.Status == PriceApprovalStatus.Waiting ? 0 : 1).ThenByDescending(a => a.CreatedAtUtc)
            .Take(MaxListed).ToListAsync(ct), ct);

    public async Task<Result<PriceApprovalDto>> AskAsync(Guid unitId, AskPriceApprovalRequest request, CancellationToken ct)
    {
        var unit = await db.Units.Include(u => u.Project).FirstOrDefaultAsync(u => u.Id == unitId, ct);
        if (unit is null)
        {
            return CatalogErrors.UnitNotFound;
        }

        var approval = PriceApproval.Ask(unit, request.Price, request.Note, tenant.UserId!.Value, clock.UtcNow);
        db.PriceApprovals.Add(approval);
        db.AddAuditEntry(clock, new AuditEntry("PRICE_APPROVAL_ASKED", nameof(PriceApproval), approval.Id.ToString(), NewValuesJson: AuditJson.Serialize(new { unit.Code, approval.CurrentPrice, approval.NewPrice })));
        db.AddOutboxEvent(new CompanyOwnerNoticeDomainEvent(
            Guid.CreateVersion7(), clock.UtcNow, unit.TenantId, $"A lower price for unit {unit.Code} needs your approval", $"سعر أقل للوحدة {unit.Code} مستني موافقتك",
            $"{unit.Price:N0} → {request.Price:N0} {unit.CurrencyCode}", $"{unit.Price:N0} ← {request.Price:N0} {unit.CurrencyCode}", Page));
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.IsDuplicateKey())
        {
            return Error.Conflict("PRICE_APPROVAL_ALREADY_WAITING", "There is already a price waiting for approval on this unit.");
        }

        return (await ToDtosAsync([approval], ct))[0];
    }

    public async Task<Result<PriceApprovalDto>> DecideAsync(Guid id, DecidePriceApprovalRequest request, CancellationToken ct)
    {
        var approval = await db.PriceApprovals.Include(a => a.Unit!.Project).FirstOrDefaultAsync(a => a.Id == id, ct);
        if (approval?.Unit is not { } unit)
        {
            return Error.NotFound("PRICE_APPROVAL_NOT_FOUND", "The request does not exist.");
        }

        if (approval.Status != PriceApprovalStatus.Waiting)
        {
            return Error.Conflict("PRICE_APPROVAL_CLOSED", "This request was already answered.");
        }

        // The manager agreed to a drop from the price on the request, not from a price that changed since.
        if (request.Approve && unit.Price != approval.CurrentPrice)
        {
            return Error.Conflict("PRICE_CHANGED_SINCE_REQUEST", "The price of the unit changed after this request. Refuse it and ask for a new one.");
        }

        var now = clock.UtcNow;
        approval.Decide(request.Approve, request.Reason, tenant.UserId!.Value, now);
        if (request.Approve && unit.SetPrice(approval.NewPrice, ChangeSource.Manual, tenant.UserId, now) is { } change)
        {
            db.UnitPriceHistory.Add(change);
            db.AddAuditEntry(clock, new AuditEntry("UNIT_PRICE_CHANGED", nameof(Unit), unit.Id.ToString(), AuditJson.Serialize(new { Price = change.OldPrice }), AuditJson.Serialize(new { Price = change.NewPrice })));
            db.AddOutboxEvent(new ProjectUpdatedEvent(Guid.CreateVersion7(), now, unit.ProjectId, "prices", 1, unit.Id));
        }

        db.AddAuditEntry(clock, new AuditEntry(request.Approve ? "PRICE_APPROVED" : "PRICE_REFUSED", nameof(PriceApproval), approval.Id.ToString()));
        db.AddOutboxEvent(new CompanyOwnerNoticeDomainEvent(
            Guid.CreateVersion7(), now, unit.TenantId,
            request.Approve ? $"The new price of unit {unit.Code} is approved" : $"The new price of unit {unit.Code} is refused",
            request.Approve ? $"اتوافق على السعر الجديد للوحدة {unit.Code}" : $"السعر الجديد للوحدة {unit.Code} اترفض",
            approval.DecisionReason ?? $"{approval.NewPrice:N0} {unit.CurrencyCode}", approval.DecisionReason ?? $"{approval.NewPrice:N0} {unit.CurrencyCode}", Page, approval.RequestedByUserId));
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return CatalogErrors.UnitChanged;
        }

        return (await ToDtosAsync([approval], ct))[0];
    }

    private async Task<IReadOnlyList<PriceApprovalDto>> ToDtosAsync(List<PriceApproval> approvals, CancellationToken ct)
    {
        var names = new Dictionary<Guid, string?>();
        foreach (var userId in approvals.SelectMany(a => new[] { a.RequestedByUserId, a.DecidedByUserId ?? a.RequestedByUserId }).Distinct())
        {
            names[userId] = (await people.GetActiveCompanyEmployeeAsync(tenant.TenantId!.Value, userId, ct)).FullName;
        }

        return approvals.Select(a => new PriceApprovalDto(
            a.Id, a.Unit!.ProjectId, a.Unit.Project!.Name, a.UnitId, a.Unit.Code, a.CurrentPrice, a.NewPrice, a.Unit.CurrencyCode, a.Note,
            names[a.RequestedByUserId], a.CreatedAtUtc, a.Status, a.DecidedByUserId is { } decider ? names[decider] : null, a.DecidedAtUtc, a.DecisionReason)).ToList();
    }
}

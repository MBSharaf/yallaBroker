using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Primitives;

namespace Platform.Modules.Billing.Application;

public sealed record SaveDiscountCodeRequest(string Code, int PercentOff, string? PlanCode, int? MaxUses, DateTime StartsAtUtc, DateTime EndsAtUtc);

public sealed record DiscountCodeDto(
    Guid Id, string Code, int PercentOff, string? PlanCode, int? MaxUses, int Uses, DateTime StartsAtUtc, DateTime EndsAtUtc, bool IsStopped, bool IsOpen);

public sealed record CheckDiscountRequest(string Code);

/// <param name="PlanCode">Null means every plan.</param>
public sealed record DiscountOfferDto(string Code, int PercentOff, string? PlanCode);

public sealed class SaveDiscountCodeValidator : AbstractValidator<SaveDiscountCodeRequest>
{
    public SaveDiscountCodeValidator()
    {
        RuleFor(x => x.Code).NotEmpty().Matches("^[A-Za-z0-9-]{3,30}$").WithMessage("Use 3 to 30 English letters, numbers or dashes.");
        RuleFor(x => x.PercentOff).InclusiveBetween(1, 90);
        RuleFor(x => x.MaxUses).GreaterThan(0).When(x => x.MaxUses.HasValue);
        RuleFor(x => x.EndsAtUtc).GreaterThan(x => x.StartsAtUtc);
    }
}

public sealed class CheckDiscountValidator : AbstractValidator<CheckDiscountRequest>
{
    public CheckDiscountValidator() => RuleFor(x => x.Code).NotEmpty().MaximumLength(30);
}

public interface IDiscountCodeService
{
    Task<IReadOnlyList<DiscountCodeDto>> ListAsync(CancellationToken ct = default);
    Task<Result<DiscountCodeDto>> CreateAsync(SaveDiscountCodeRequest request, CancellationToken ct = default);
    Task<Result> StopAsync(Guid id, CancellationToken ct = default);
    Task<Result<DiscountOfferDto>> CheckAsync(CheckDiscountRequest request, CancellationToken ct = default);

    /// <param name="plan">Null asks whether the company can use the code at all.</param>
    Task<Result<DiscountCode>> FindUsableAsync(string code, PricingPlan? plan, Guid tenantId, CancellationToken ct = default);
}

public sealed class DiscountCodeService(BillingDbContext db, TenantContext tenant, IDateTimeProvider clock) : IDiscountCodeService
{
    /// <summary>A started payment keeps its place this long, so that the last use is not sold twice.</summary>
    private static readonly TimeSpan OpenCheckoutLife = TimeSpan.FromHours(1);

    private static readonly Error NotUsable = Error.Conflict("DISCOUNT_CODE_NOT_USABLE", "This discount code is not valid for this plan, or it ended.");
    private static readonly Error AlreadyUsed = Error.Conflict("DISCOUNT_CODE_ALREADY_USED", "Your company already used this discount code.");

    public async Task<IReadOnlyList<DiscountCodeDto>> ListAsync(CancellationToken ct = default)
    {
        using var bypass = tenant.BeginTemporarySystemBypass();
        var now = clock.UtcNow;
        var codes = await db.DiscountCodes.AsNoTracking().OrderByDescending(c => c.CreatedAtUtc).Take(100).ToListAsync(ct);
        var uses = await db.PaymentTransactions.AsNoTracking()
            .Where(t => t.DiscountCode != null && t.Status == PaymentTransactionStatus.Succeeded)
            .GroupBy(t => t.DiscountCode!)
            .Select(g => new { Code = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Code, x => x.Count, ct);
        return codes.Select(c => ToDto(c, uses.GetValueOrDefault(c.Code), now)).ToList();
    }

    public async Task<Result<DiscountCodeDto>> CreateAsync(SaveDiscountCodeRequest request, CancellationToken ct = default)
    {
        var planCode = string.IsNullOrWhiteSpace(request.PlanCode) ? null : request.PlanCode.Trim().ToUpperInvariant();
        if (planCode is not null && !await db.PricingPlans.AnyAsync(p => p.PlanCode == planCode, ct))
        {
            return BillingErrors.PlanNotFound;
        }

        var normalized = DiscountCode.Normalize(request.Code);
        if (await db.DiscountCodes.AnyAsync(c => c.Code == normalized, ct))
        {
            return Error.Conflict("DISCOUNT_CODE_EXISTS", "This discount code already exists.");
        }

        var code = DiscountCode.Create(normalized, request.PercentOff, planCode, request.MaxUses, request.StartsAtUtc.ToUniversalTime(), request.EndsAtUtc.ToUniversalTime(), clock.UtcNow);
        db.DiscountCodes.Add(code);
        db.AddAuditEntry(clock, new AuditEntry("Billing.DiscountCodeCreated", nameof(DiscountCode), code.Id.ToString(), NewValuesJson: AuditJson.Serialize(request)));
        await db.SaveChangesAsync(ct);
        return ToDto(code, 0, clock.UtcNow);
    }

    public async Task<Result> StopAsync(Guid id, CancellationToken ct = default)
    {
        var code = await db.DiscountCodes.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (code is null)
        {
            return Result.Failure(Error.NotFound("DISCOUNT_CODE_NOT_FOUND", "Discount code not found."));
        }

        code.Stop(clock.UtcNow);
        db.AddAuditEntry(clock, new AuditEntry("Billing.DiscountCodeStopped", nameof(DiscountCode), code.Id.ToString()));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<DiscountOfferDto>> CheckAsync(CheckDiscountRequest request, CancellationToken ct = default)
    {
        var code = await FindUsableAsync(request.Code, null, tenant.TenantId!.Value, ct);
        return code.IsSuccess ? new DiscountOfferDto(code.Value.Code, code.Value.PercentOff, code.Value.PlanCode) : code.Error;
    }

    public async Task<Result<DiscountCode>> FindUsableAsync(string code, PricingPlan? plan, Guid tenantId, CancellationToken ct = default)
    {
        var normalized = DiscountCode.Normalize(code);
        var now = clock.UtcNow;
        var found = await db.DiscountCodes.AsNoTracking().FirstOrDefaultAsync(c => c.Code == normalized, ct);
        if (found is null || !found.IsOpenAt(now)
            || (plan is not null && (!found.Covers(plan.PlanCode) || plan.AudienceType is not (BillingAudienceType.Developer or BillingAudienceType.Brokerage))))
        {
            return NotUsable;
        }

        using var bypass = tenant.BeginTemporarySystemBypass();
        var openSince = now - OpenCheckoutLife;
        var payments = db.PaymentTransactions.AsNoTracking().Where(t => t.DiscountCode == normalized);
        if (await payments.AnyAsync(t => t.TenantId == tenantId && t.Status == PaymentTransactionStatus.Succeeded, ct))
        {
            return AlreadyUsed;
        }

        if (found.MaxUses is { } maxUses)
        {
            var taken = await payments.CountAsync(t => t.TenantId != tenantId
                && (t.Status == PaymentTransactionStatus.Succeeded || (t.Status == PaymentTransactionStatus.Pending && t.CreatedAtUtc >= openSince)), ct);
            if (taken >= maxUses)
            {
                return NotUsable;
            }
        }

        return found;
    }

    private static DiscountCodeDto ToDto(DiscountCode c, int uses, DateTime now) => new(
        c.Id, c.Code, c.PercentOff, c.PlanCode, c.MaxUses, uses, c.StartsAtUtc, c.EndsAtUtc, c.IsStopped, c.IsOpenAt(now));
}

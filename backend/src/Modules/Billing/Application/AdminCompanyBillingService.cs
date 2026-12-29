using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Platform.Infrastructure.Spreadsheets;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Billing.Application;

public sealed record AdminCompanyBillingDto(CompanyUsageDto Usage, AdminSubscriptionDto? Subscription, IReadOnlyList<PaymentTransactionDto> Payments, IReadOnlyList<AiMonthDto> AiMonths);

public sealed record AiMonthDto(DateOnly Month, int Messages);

public sealed record GrantPlanRequest(string PlanCode, int Months, string Reason);

public sealed record GrantAiMessagesRequest(int Messages, string Reason);

public sealed record SavePriceRequest(decimal ActualAmount, decimal? OriginalAmount);

public sealed record SavedPriceDto(string PlanCode, string RegionCode, string CurrencyCode, decimal ActualAmount, decimal? OriginalAmount);

public sealed class GrantPlanValidator : AbstractValidator<GrantPlanRequest>
{
    public GrantPlanValidator()
    {
        RuleFor(x => x.PlanCode).NotEmpty();
        RuleFor(x => x.Months).InclusiveBetween(1, 12);
        RuleFor(x => x.Reason).NotEmpty().MaximumLength(300);
    }
}

public sealed class GrantAiMessagesValidator : AbstractValidator<GrantAiMessagesRequest>
{
    public GrantAiMessagesValidator()
    {
        RuleFor(x => x.Messages).InclusiveBetween(1, 100_000);
        RuleFor(x => x.Reason).NotEmpty().MaximumLength(300);
    }
}

public sealed class SavePriceValidator : AbstractValidator<SavePriceRequest>
{
    public SavePriceValidator()
    {
        RuleFor(x => x.ActualAmount).InclusiveBetween(0m, 10_000_000m);
        RuleFor(x => x.OriginalAmount).GreaterThan(x => x.ActualAmount).When(x => x.OriginalAmount.HasValue)
            .WithMessage("The old price must be higher than the new price.");
    }
}

/// <summary>What the platform team changes by hand in what companies pay. Every change is written to the audit log with its reason.</summary>
public interface IAdminCompanyBillingService
{
    Task<AdminCompanyBillingDto> GetAsync(Guid companyId, CancellationToken ct = default);
    Task<Result<AdminCompanyBillingDto>> GrantPlanAsync(Guid companyId, GrantPlanRequest request, CancellationToken ct = default);
    Task<Result<AdminCompanyBillingDto>> GrantAiMessagesAsync(Guid companyId, GrantAiMessagesRequest request, CancellationToken ct = default);
    Task<Result<SavedPriceDto>> SavePriceAsync(string planCode, string regionCode, SavePriceRequest request, CancellationToken ct = default);
    Task<byte[]> ExportRevenueAsync(bool arabic, CancellationToken ct = default);
}

public sealed class AdminCompanyBillingService(
    BillingDbContext db,
    CompanyEntitlementService entitlements,
    IBillingFulfillmentService fulfillment,
    ICompanyBillingProfileReader companies,
    ICompanyDirectory directory,
    IMemoryCache cache,
    TenantContext tenant,
    IDateTimeProvider clock) : IAdminCompanyBillingService
{
    private const int MaxPayments = 50;
    private const int ExportMonths = 12;
    private const int ShownAiMonths = 12;
    private const int MaxExportedPayments = 20_000;

    public async Task<AdminCompanyBillingDto> GetAsync(Guid companyId, CancellationToken ct = default)
    {
        var usage = await entitlements.GetUsageAsync(companyId, ct);
        using var bypass = tenant.BeginTemporarySystemBypass();
        var subscription = await db.TenantSubscriptions.AsNoTracking()
            .Where(s => s.TenantId == companyId)
            .Select(s => new
            {
                Row = s,
                Plan = db.PricingPlans.Where(p => p.Id == s.PricingPlanId).Select(p => new { p.NameEn, p.NameAr }).FirstOrDefault()
            })
            .FirstOrDefaultAsync(ct);
        var payments = await db.PaymentTransactions.AsNoTracking()
            .Where(t => t.TenantId == companyId)
            .OrderByDescending(t => t.CreatedAtUtc)
            .Take(MaxPayments)
            .Select(PaymobCheckoutService.TransactionProjection)
            .ToListAsync(ct);
        var months = await db.TenantAiMonths.AsNoTracking()
            .Where(m => m.TenantId == companyId)
            .OrderByDescending(m => m.MonthKey)
            .Take(ShownAiMonths)
            .Select(m => new { m.MonthKey, m.Messages })
            .ToListAsync(ct);
        return new AdminCompanyBillingDto(
            usage,
            subscription is null
                ? null
                : new AdminSubscriptionDto(
                    subscription.Row.Id, companyId, null, subscription.Row.PlanCode, subscription.Plan?.NameEn, subscription.Plan?.NameAr,
                    subscription.Row.RegionCode, subscription.Row.CurrencyCode, subscription.Row.LockedActualAmount,
                    subscription.Row.Status, subscription.Row.CurrentPeriodEndUtc, subscription.Row.CurrentPeriodStartUtc),
            payments,
            months.Select(m => new AiMonthDto(new DateOnly(m.MonthKey / 100, m.MonthKey % 100, 1), m.Messages)).ToList());
    }

    public async Task<Result<AdminCompanyBillingDto>> GrantPlanAsync(Guid companyId, GrantPlanRequest request, CancellationToken ct = default)
    {
        using (tenant.BeginTemporarySystemBypass())
        {
            if (await companies.GetAsync(companyId, ct) is not { } company)
            {
                return Error.NotFound("COMPANY_NOT_FOUND", "Company not found.");
            }

            var region = BillingRegions.NormalizeToSupportedRegion(company.CountryCode);
            var planCode = request.PlanCode.Trim().ToUpperInvariant();
            var price = await db.RegionalPlanPrices.AsNoTracking().Include(p => p.Plan)
                .FirstOrDefaultAsync(p => p.Plan.PlanCode == planCode && p.RegionCode == region && p.Plan.IsActive, ct);
            if (price is null)
            {
                return BillingErrors.PlanNotFound;
            }

            var audience = company.CompanyType == CompanyType.Brokerage ? BillingAudienceType.Brokerage : BillingAudienceType.Developer;
            if (price.Plan.AudienceType != audience || price.ActualAmount <= 0m)
            {
                return BillingErrors.AudienceMismatch;
            }

            var now = clock.UtcNow;
            var subscription = await db.TenantSubscriptions.FirstOrDefaultAsync(s => s.TenantId == companyId, ct);
            if (subscription is null)
            {
                subscription = TenantSubscription.ActivateNew(
                    companyId, price.PricingPlanId, planCode, region, price.CurrencyCode, price.ActualAmount,
                    now, now.AddMonths(request.Months), price.Plan.GrantsPlatformVip);
                db.TenantSubscriptions.Add(subscription);
            }
            else
            {
                subscription.ApplyPayment(
                    price.PricingPlanId, planCode, region, price.CurrencyCode, price.ActualAmount, price.Plan.GrantsPlatformVip, request.Months, now);
            }

            Audit("Billing.PlanGranted", nameof(TenantSubscription), subscription.Id, companyId, request);
            await db.SaveChangesAsync(ct);
        }

        await fulfillment.DeliverAsync(companyId, ct);
        return await GetAsync(companyId, ct);
    }

    public async Task<Result<AdminCompanyBillingDto>> GrantAiMessagesAsync(Guid companyId, GrantAiMessagesRequest request, CancellationToken ct = default)
    {
        using (tenant.BeginTemporarySystemBypass())
        {
            if (await companies.GetAsync(companyId, ct) is null)
            {
                return Error.NotFound("COMPANY_NOT_FOUND", "Company not found.");
            }

            var usage = await db.TenantAiUsages.FirstOrDefaultAsync(u => u.TenantId == companyId, ct);
            if (usage is null)
            {
                usage = TenantAiUsage.Create(companyId, clock.UtcNow);
                db.TenantAiUsages.Add(usage);
            }

            usage.AddPurchased(request.Messages);
            Audit("Billing.AiMessagesGranted", nameof(TenantAiUsage), usage.Id, companyId, request);
            await db.SaveChangesAsync(ct);
        }

        return await GetAsync(companyId, ct);
    }

    public async Task<Result<SavedPriceDto>> SavePriceAsync(string planCode, string regionCode, SavePriceRequest request, CancellationToken ct = default)
    {
        var code = planCode.Trim().ToUpperInvariant();
        var region = regionCode.Trim().ToUpperInvariant();
        var price = await db.RegionalPlanPrices.Include(p => p.Plan).FirstOrDefaultAsync(p => p.Plan.PlanCode == code && p.RegionCode == region, ct);
        if (price is null)
        {
            return BillingErrors.PlanNotFound;
        }

        // A free plan that starts to cost money, or the other way round, changes what the plan is, not only its price.
        if ((price.ActualAmount == 0m) != (request.ActualAmount == 0m))
        {
            return Error.Conflict("PLAN_FREE_STATE_LOCKED", "A free plan stays free, and a paid plan stays paid.");
        }

        var before = AuditJson.Serialize(new { price.ActualAmount, price.DisplayOriginalAmount });
        price.ChangeByAdmin(request.ActualAmount, request.OriginalAmount, clock.UtcNow);
        db.AddAuditEntry(clock, new AuditEntry(
            "Billing.PriceChanged", nameof(RegionalPlanPrice), price.Id.ToString(), before,
            AuditJson.Serialize(new { PlanCode = code, RegionCode = region, request.ActualAmount, request.OriginalAmount })));
        await db.SaveChangesAsync(ct);
        cache.Remove(BillingPricingService.CacheKeyOf(region));
        return new SavedPriceDto(code, region, price.CurrencyCode, price.ActualAmount, price.DisplayOriginalAmount);
    }

    public async Task<byte[]> ExportRevenueAsync(bool arabic, CancellationToken ct = default)
    {
        using var bypass = tenant.BeginTemporarySystemBypass();
        var now = clock.UtcNow;
        var since = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(1 - ExportMonths);
        var payments = await db.PaymentTransactions.AsNoTracking()
            .Where(t => t.CompletedAtUtc >= since && (t.Status == PaymentTransactionStatus.Succeeded || t.Status == PaymentTransactionStatus.Refunded))
            .OrderByDescending(t => t.CompletedAtUtc)
            .Take(MaxExportedPayments)
            .Select(t => new { t.TenantId, t.PlanCode, t.Quantity, t.RegionCode, t.CurrencyCode, t.PaidAmountCents, t.Status, t.CompletedAtUtc, t.PaymobTransactionId, t.DiscountCode })
            .ToListAsync(ct);
        var names = await directory.GetNamesAsync(payments.Select(p => p.TenantId).Distinct().ToArray(), ct);
        var active = await db.TenantSubscriptions.AsNoTracking()
            .Where(s => s.Status == SubscriptionStatus.Active && s.CurrentPeriodEndUtc > now)
            .GroupBy(s => new { s.PlanCode, s.CurrencyCode })
            .Select(g => new { g.Key.PlanCode, g.Key.CurrencyCode, Count = g.Count(), Monthly = g.Sum(s => s.LockedActualAmount) })
            .OrderBy(g => g.PlanCode)
            .ToListAsync(ct);

        string T(string english, string arabicText) => arabic ? arabicText : english;
        var paid = payments.Where(p => p.Status == PaymentTransactionStatus.Succeeded).ToList();
        var months = paid
            .GroupBy(p => (Month: new DateOnly(p.CompletedAtUtc!.Value.Year, p.CompletedAtUtc.Value.Month, 1), p.CurrencyCode))
            .OrderByDescending(g => g.Key.Month)
            .Select(g => (IReadOnlyList<object?>)[g.Key.Month, g.Key.CurrencyCode, g.Count(), g.Sum(p => p.PaidAmountCents ?? 0) / 100m])
            .ToList();
        return Workbook.Write(
        [
            new SheetData("Dashboard", [T("Month", "الشهر"), T("Currency", "العملة"), T("Payments", "عدد الدفعات"), T("Revenue", "الإيراد")], months),
            new SheetData(T("Active plans", "الباقات الشغالة"), [T("Plan", "الباقة"), T("Currency", "العملة"), T("Companies", "الشركات"), T("Monthly total", "الإجمالي الشهري")],
                active.Select(a => (IReadOnlyList<object?>)[a.PlanCode, a.CurrencyCode, a.Count, a.Monthly]).ToList()),
            new SheetData(T("Payments", "الدفعات"),
                [T("Date", "التاريخ"), T("Company", "الشركة"), T("Item", "البند"), T("Quantity", "الكمية"), T("Region", "المنطقة"), T("Currency", "العملة"), T("Paid", "المدفوع"), T("Status", "الحالة"), T("Discount code", "كود الخصم"), T("Paymob number", "رقم Paymob")],
                payments.Select(p => (IReadOnlyList<object?>)
                [
                    p.CompletedAtUtc, names.GetValueOrDefault(p.TenantId), p.PlanCode, p.Quantity, p.RegionCode, p.CurrencyCode, (p.PaidAmountCents ?? 0) / 100m,
                    p.Status == PaymentTransactionStatus.Refunded ? T("Refunded", "مرتجع") : T("Paid", "مدفوع"), p.DiscountCode, p.PaymobTransactionId
                ]).ToList()),
        ], arabic);
    }

    private void Audit(string action, string entity, Guid entityId, Guid companyId, object change)
        => db.AddAuditEntry(clock, new AuditEntry(action, entity, entityId.ToString(), NewValuesJson: AuditJson.Serialize(change), OverrideTenantId: companyId));
}

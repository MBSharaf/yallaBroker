using Microsoft.EntityFrameworkCore;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Billing.Application;

public sealed record AdminSubscriptionDto(
    Guid Id,
    Guid CompanyId,
    string? CompanyName,
    string PlanCode,
    string? PlanNameEn,
    string? PlanNameAr,
    string RegionCode,
    string CurrencyCode,
    decimal MonthlyAmount,
    SubscriptionStatus Status,
    DateTime CurrentPeriodEndUtc,
    DateTime CurrentPeriodStartUtc);

/// <param name="Month">First day of the UTC month.</param>
public sealed record MonthlyRevenueDto(DateOnly Month, string CurrencyCode, decimal Amount);

public sealed record RegionSubscriptionsDto(string RegionCode, int ActiveSubscriptions);

public sealed record AdminBillingSummaryDto(
    int ActiveSubscriptions,
    int EndingThisWeek,
    int ExpiredSubscriptions,
    int FailedPaymentsLast30Days,
    IReadOnlyList<RegionSubscriptionsDto> Regions,
    IReadOnlyList<MonthlyRevenueDto> Revenue);

/// <summary>What companies pay the platform. It never touches what companies sell.</summary>
public interface IAdminBillingService
{
    Task<AdminBillingSummaryDto> GetSummaryAsync(CancellationToken ct = default);
    Task<PagedResult<AdminSubscriptionDto>> ListSubscriptionsAsync(SubscriptionStatus? status, int page, int pageSize, CancellationToken ct = default);
}

public sealed class AdminBillingService(
    BillingDbContext db,
    TenantContext caller,
    ICompanyDirectory companies,
    IDateTimeProvider clock) : IAdminBillingService
{
    private const int MaxPageSize = 100;
    private const int RevenueMonths = 6;

    public async Task<AdminBillingSummaryDto> GetSummaryAsync(CancellationToken ct = default)
    {
        using var bypass = caller.BeginTemporarySystemBypass();
        var now = clock.UtcNow;
        var nextWeek = now.AddDays(7);
        var lastMonth = now.AddDays(-30);
        var firstMonth = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(1 - RevenueMonths);

        var subscriptions = db.TenantSubscriptions.AsNoTracking();
        var active = subscriptions.Where(s => s.Status == SubscriptionStatus.Active && s.CurrentPeriodEndUtc > now);
        var regions = await active
            .GroupBy(s => s.RegionCode)
            .Select(g => new RegionSubscriptionsDto(g.Key, g.Count()))
            .ToListAsync(ct);
        var endingSoon = await active.CountAsync(s => s.CurrentPeriodEndUtc <= nextWeek, ct);
        var expired = await subscriptions.CountAsync(s => s.Status == SubscriptionStatus.Expired || s.CurrentPeriodEndUtc <= now, ct);
        var failed = await db.PaymentTransactions.AsNoTracking()
            .CountAsync(t => t.Status == PaymentTransactionStatus.Failed && t.CreatedAtUtc >= lastMonth, ct);
        var revenue = await db.PaymentTransactions.AsNoTracking()
            .Where(t => t.Status == PaymentTransactionStatus.Succeeded && t.CompletedAtUtc >= firstMonth && t.PaidAmountCents != null)
            .GroupBy(t => new { t.CompletedAtUtc!.Value.Year, t.CompletedAtUtc!.Value.Month, t.CurrencyCode })
            .Select(g => new { g.Key.Year, g.Key.Month, g.Key.CurrencyCode, Cents = g.Sum(t => t.PaidAmountCents!.Value) })
            .ToListAsync(ct);

        return new AdminBillingSummaryDto(
            regions.Sum(r => r.ActiveSubscriptions),
            endingSoon,
            expired,
            failed,
            regions.OrderByDescending(r => r.ActiveSubscriptions).ToList(),
            revenue
                .Select(r => new MonthlyRevenueDto(new DateOnly(r.Year, r.Month, 1), r.CurrencyCode, r.Cents / 100m))
                .OrderBy(r => r.Month)
                .ToList());
    }

    public async Task<PagedResult<AdminSubscriptionDto>> ListSubscriptionsAsync(SubscriptionStatus? status, int page, int pageSize, CancellationToken ct = default)
    {
        using var bypass = caller.BeginTemporarySystemBypass();
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);
        var query = db.TenantSubscriptions.AsNoTracking().Where(s => status == null || s.Status == status);
        var total = await query.CountAsync(ct);
        var rows = await query
            .OrderBy(s => s.Status)
            .ThenBy(s => s.CurrentPeriodEndUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(s => new
            {
                s.Id, s.TenantId, s.PlanCode, s.RegionCode, s.CurrencyCode, s.LockedActualAmount, s.Status, s.CurrentPeriodEndUtc, s.CurrentPeriodStartUtc,
                Plan = db.PricingPlans.Where(p => p.Id == s.PricingPlanId).Select(p => new { p.NameEn, p.NameAr }).FirstOrDefault()
            })
            .ToListAsync(ct);
        var names = await companies.GetNamesAsync(rows.Select(r => r.TenantId).ToArray(), ct);

        var items = rows
            .Select(r => new AdminSubscriptionDto(
                r.Id, r.TenantId, names.GetValueOrDefault(r.TenantId), r.PlanCode, r.Plan?.NameEn, r.Plan?.NameAr,
                r.RegionCode, r.CurrencyCode, r.LockedActualAmount, r.Status, r.CurrentPeriodEndUtc, r.CurrentPeriodStartUtc))
            .ToList();
        return new PagedResult<AdminSubscriptionDto>(items, total, page, pageSize);
    }
}

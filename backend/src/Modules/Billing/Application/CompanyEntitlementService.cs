using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Billing.Application;

public sealed class CompanyEntitlementService(
    BillingDbContext db,
    ICompanyBillingProfileReader companies,
    TenantContext tenantContext,
    IDateTimeProvider clock,
    ILogger<CompanyEntitlementService> logger) : ICompanyEntitlementReader, IAiMessageQuota
{
    public async Task<CompanyEntitlements> GetAsync(Guid companyId, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var now = clock.UtcNow;
        var company = await companies.GetAsync(companyId, cancellationToken)
            ?? throw new InvalidOperationException($"Company {companyId} does not exist.");

        var paidPlanCode = await db.TenantSubscriptions.AsNoTracking().IgnoreQueryFilters()
            .Where(s => !s.IsDeleted && s.TenantId == companyId
                && s.Status == SubscriptionStatus.Active && s.CurrentPeriodEndUtc > now)
            .Select(s => s.PlanCode)
            .FirstOrDefaultAsync(cancellationToken);
        var planCode = paidPlanCode ?? (company.CompanyType == CompanyType.Brokerage
            ? BillingPlanCodes.DefaultBrokerage
            : BillingPlanCodes.DefaultDeveloper);

        var plan = await db.PricingPlans.AsNoTracking().FirstOrDefaultAsync(p => p.PlanCode == planCode, cancellationToken);
        if (plan is null)
        {
            // A missing price list is our mistake, so it must not lock customers out of their work.
            logger.LogError("Plan {PlanCode} is missing from the price list; limits are not applied.", planCode);
            return new CompanyEntitlements(planCode, paidPlanCode is not null, null, null, null);
        }

        var includedSeats = plan.GetIncludedSeatsForRegion(BillingRegions.NormalizeToSupportedRegion(company.CountryCode));
        var maxSeats = includedSeats + await CountExtraSeatsAsync(companyId, now, cancellationToken);
        return new CompanyEntitlements(planCode, paidPlanCode is not null, maxSeats, plan.IncludedProjects, plan.IncludedAiMessages);
    }

    /// <summary>The caller's limits and how much of the monthly messages is gone.</summary>
    public async Task<CompanyUsageDto> GetUsageAsync(Guid companyId, CancellationToken cancellationToken = default)
    {
        var limits = await GetAsync(companyId, cancellationToken);
        var month = TenantAiUsage.MonthKeyOf(clock.UtcNow);
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var messages = await db.TenantAiUsages.AsNoTracking().IgnoreQueryFilters()
            .Where(u => u.TenantId == companyId)
            .Select(u => new { u.MonthKey, u.UsedThisMonth, u.PurchasedBalance })
            .FirstOrDefaultAsync(cancellationToken);
        return new CompanyUsageDto(
            limits.PlanCode,
            limits.HasPaidPlan,
            limits.MaxSeats,
            limits.MaxProjects,
            limits.MonthlyAiMessages,
            messages?.MonthKey == month ? messages.UsedThisMonth : 0,
            messages?.PurchasedBalance ?? 0);
    }

    /// <summary>A seat add-on lasts one month from its payment.</summary>
    public async Task<int> CountExtraSeatsAsync(Guid companyId, DateTime now, CancellationToken cancellationToken)
    {
        var paidAfter = now.AddMonths(-1);
        return await db.PaymentTransactions.AsNoTracking().IgnoreQueryFilters()
            .Where(t => !t.IsDeleted && t.TenantId == companyId
                && t.Status == PaymentTransactionStatus.Succeeded
                && BillingPlanCodes.SeatAddOns.Contains(t.PlanCode)
                && t.CompletedAtUtc > paidAfter)
            .SumAsync(t => t.Quantity, cancellationToken);
    }

    public async Task<bool> TryConsumeAsync(Guid developerTenantId, CancellationToken cancellationToken = default)
    {
        var included = (await GetAsync(developerTenantId, cancellationToken)).MonthlyAiMessages ?? int.MaxValue;
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        await EnsureUsageRowAsync(developerTenantId, cancellationToken);

        // Single UPDATE statements, so two messages at the same moment cannot spend the same allowance.
        var month = TenantAiUsage.MonthKeyOf(clock.UtcNow);
        var usage = db.TenantAiUsages.IgnoreQueryFilters().Where(u => u.TenantId == developerTenantId);
        var fromPlan = await usage
            .Where(u => u.MonthKey == month ? u.UsedThisMonth < included : included > 0)
            .ExecuteUpdateAsync(s => s
                .SetProperty(u => u.UsedThisMonth, u => u.MonthKey == month ? u.UsedThisMonth + 1 : 1)
                .SetProperty(u => u.MonthKey, month), cancellationToken);
        if (fromPlan > 0)
        {
            return true;
        }

        return await usage
            .Where(u => u.PurchasedBalance > 0)
            .ExecuteUpdateAsync(s => s.SetProperty(u => u.PurchasedBalance, u => u.PurchasedBalance - 1), cancellationToken) > 0;
    }

    private async Task EnsureUsageRowAsync(Guid tenantId, CancellationToken cancellationToken)
    {
        if (await db.TenantAiUsages.IgnoreQueryFilters().AnyAsync(u => u.TenantId == tenantId, cancellationToken))
        {
            return;
        }

        var usage = TenantAiUsage.Create(tenantId, clock.UtcNow);
        db.TenantAiUsages.Add(usage);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            db.Entry(usage).State = EntityState.Detached;
            if (!await db.TenantAiUsages.IgnoreQueryFilters().AnyAsync(u => u.TenantId == tenantId, cancellationToken))
            {
                throw;
            }
        }
    }
}

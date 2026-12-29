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
    ICompanySeatCounter seats,
    ICompanyProjectCounter projects,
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

        var subscription = await db.TenantSubscriptions.AsNoTracking().IgnoreQueryFilters()
            .Where(s => !s.IsDeleted && s.TenantId == companyId)
            .Select(s => new { s.PlanCode, s.Status, s.CurrentPeriodEndUtc })
            .FirstOrDefaultAsync(cancellationToken);
        var state = StateOf(company, subscription?.PlanCode, subscription?.Status, subscription?.CurrentPeriodEndUtc, now);
        var plan = await db.PricingPlans.AsNoTracking().FirstOrDefaultAsync(p => p.PlanCode == state.PlanCode, cancellationToken);
        if (plan is null)
        {
            // A missing price list is our mistake, so it must not lock customers out of their work.
            logger.LogError("Plan {PlanCode} is missing from the price list; limits are not applied.", state.PlanCode);
        }

        return LimitsOf(company, state, plan, await CountExtraSeatsAsync(companyId, now, cancellationToken));
    }

    internal sealed record PlanState(string PlanCode, CompanyPlanState State, DateTime? WorksUntilUtc, DateTime? TrialStartedAtUtc = null);

    /// <summary>Brokerages fall back to their free plan. A developer gets a free first month, then a few days to pay.</summary>
    internal static PlanState StateOf(CompanyBillingProfile company, string? subscribedPlan, SubscriptionStatus? status, DateTime? endUtc, DateTime now)
    {
        if (subscribedPlan is not null && status == SubscriptionStatus.Active && endUtc > now)
        {
            return new PlanState(subscribedPlan, CompanyPlanState.Paid, null);
        }

        if (company.CompanyType == CompanyType.Brokerage)
        {
            return new PlanState(BillingPlanCodes.DefaultBrokerage, CompanyPlanState.Free, null);
        }

        // A company that ever had a plan has used its first month.
        var trialEnd = subscribedPlan is null ? company.ApprovedAtUtc?.AddMonths(BillingPlanCodes.TrialMonths) : null;
        if (trialEnd > now)
        {
            return new PlanState(BillingPlanCodes.TrialDeveloper, CompanyPlanState.Trial, trialEnd, company.ApprovedAtUtc);
        }

        var worksUntil = (endUtc ?? trialEnd)?.AddDays(BillingPlanCodes.GraceDays);
        return new PlanState(
            subscribedPlan ?? BillingPlanCodes.DefaultDeveloper,
            worksUntil <= now ? CompanyPlanState.Stopped : CompanyPlanState.Grace,
            worksUntil);
    }

    internal static CompanyEntitlements LimitsOf(CompanyBillingProfile company, PlanState state, PricingPlan? plan, int extraSeats)
        => new(
            state.PlanCode,
            state.State,
            plan?.GetIncludedSeatsForRegion(BillingRegions.NormalizeToSupportedRegion(company.CountryCode)) + extraSeats,
            plan?.IncludedProjects,
            plan?.IncludedAiMessages,
            state.WorksUntilUtc,
            state.TrialStartedAtUtc);

    /// <summary>The company's limits and how much of them is used.</summary>
    public async Task<CompanyUsageDto> GetUsageAsync(Guid companyId, CancellationToken cancellationToken = default)
    {
        var limits = await GetAsync(companyId, cancellationToken);
        var now = clock.UtcNow;
        var month = TenantAiUsage.MonthKeyOf(now);
        var thisMonth = DateOnly.FromDateTime(now);
        thisMonth = thisMonth.AddDays(1 - thisMonth.Day);
        var seatCount = await seats.CountAsync(companyId, thisMonth, cancellationToken);
        var projectCount = await projects.CountAsync(companyId, thisMonth, cancellationToken);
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
            messages?.PurchasedBalance ?? 0,
            limits.WorksUntilUtc,
            limits.IsStopped,
            limits.State,
            seatCount.GetValueOrDefault(companyId)?.Used ?? 0,
            projectCount.GetValueOrDefault(companyId)?.Used ?? 0,
            limits.TrialStartedAtUtc);
    }

    public Task<int> CountExtraSeatsAsync(Guid companyId, DateTime now, CancellationToken cancellationToken)
        => PaidSeats(db, now).Where(t => t.TenantId == companyId).SumAsync(t => t.Quantity, cancellationToken);

    /// <summary>A seat add-on lasts one month from its payment.</summary>
    internal static IQueryable<PaymentTransaction> PaidSeats(BillingDbContext db, DateTime now)
    {
        var paidAfter = now.AddMonths(-1);
        return db.PaymentTransactions.AsNoTracking().IgnoreQueryFilters()
            .Where(t => !t.IsDeleted
                && t.Status == PaymentTransactionStatus.Succeeded
                && BillingPlanCodes.SeatAddOns.Contains(t.PlanCode)
                && t.CompletedAtUtc > paidAfter);
    }

    public async Task<bool> TryConsumeAsync(Guid developerTenantId, CancellationToken cancellationToken = default)
    {
        var limits = await GetAsync(developerTenantId, cancellationToken);
        if (limits.IsStopped)
        {
            return false;
        }

        var included = limits.MonthlyAiMessages ?? int.MaxValue;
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
        var allowed = fromPlan > 0 || await usage
            .Where(u => u.PurchasedBalance > 0)
            .ExecuteUpdateAsync(s => s.SetProperty(u => u.PurchasedBalance, u => u.PurchasedBalance - 1), cancellationToken) > 0;
        if (allowed)
        {
            await AddToMonthAsync(developerTenantId, month, cancellationToken);
        }

        return allowed;
    }

    /// <summary>The allowance starts again each month, so the month's total is kept apart for the accounts.</summary>
    private async Task AddToMonthAsync(Guid tenantId, int month, CancellationToken cancellationToken)
    {
        Task<int> AddOneAsync() => db.TenantAiMonths.IgnoreQueryFilters()
            .Where(m => m.TenantId == tenantId && m.MonthKey == month)
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.Messages, m => m.Messages + 1), cancellationToken);

        if (await AddOneAsync() > 0)
        {
            return;
        }

        var first = TenantAiMonth.Create(tenantId, month, clock.UtcNow);
        db.TenantAiMonths.Add(first);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Another message of the same moment made the row.
            db.Entry(first).State = EntityState.Detached;
            if (await AddOneAsync() == 0)
            {
                throw;
            }
        }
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

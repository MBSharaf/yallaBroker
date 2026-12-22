using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;

namespace Platform.Modules.Billing.Application;

public interface IBillingFulfillmentService
{
    /// <summary>Gives the customer what they paid for. The caller saves, so payment and plan commit together.</summary>
    Task ApplyAsync(PaymentTransaction payment, PricingPlan plan, DateTime now, CancellationToken ct = default);

    /// <summary>Takes back what a refunded payment gave. The caller saves.</summary>
    Task ReverseAsync(PaymentTransaction payment, PricingPlan plan, DateTime now, CancellationToken ct = default);

    /// <summary>Updates the other modules (VIP badge, boost campaign) after the payment is saved.</summary>
    Task DeliverAsync(Guid tenantId, CancellationToken ct = default);

    /// <summary>Ends due subscriptions and repeats deliveries that failed. Runs every minute.</summary>
    Task<int> RunMaintenanceAsync(CancellationToken ct = default);
}

public sealed class BillingFulfillmentService(
    BillingDbContext db,
    ICompanyVipActivationBridge vipBridge,
    ILaunchBoostFulfillment boosts,
    TenantContext tenantContext,
    IDateTimeProvider clock,
    ILogger<BillingFulfillmentService> logger) : IBillingFulfillmentService
{
    private const int BatchSize = 100;

    public async Task ApplyAsync(PaymentTransaction payment, PricingPlan plan, DateTime now, CancellationToken ct = default)
    {
        if (plan.AudienceType is BillingAudienceType.Developer or BillingAudienceType.Brokerage)
        {
            await ApplyPlanAsync(payment, plan, now, ct);
        }
        else if (plan.PlanCode == BillingPlanCodes.AiTopUp)
        {
            var usage = await FindAiUsageAsync(payment.TenantId, ct);
            if (usage is null)
            {
                usage = TenantAiUsage.Create(payment.TenantId, now);
                db.TenantAiUsages.Add(usage);
            }

            usage.AddPurchased(payment.Quantity * BillingPlanCodes.AiTopUpMessages);
        }

        // Extra seats need no write: CompanyEntitlementService counts the paid seat payments of the last month.
        // Launch Boosts are delivered by DeliverAsync.
    }

    public async Task ReverseAsync(PaymentTransaction payment, PricingPlan plan, DateTime now, CancellationToken ct = default)
    {
        if (plan.PlanCode == BillingPlanCodes.AiTopUp)
        {
            (await FindAiUsageAsync(payment.TenantId, ct))?.RemovePurchased(payment.Quantity * BillingPlanCodes.AiTopUpMessages);
            return;
        }

        if (plan.AudienceType is not (BillingAudienceType.Developer or BillingAudienceType.Brokerage))
        {
            return;
        }

        var subscription = await FindSubscriptionAsync(payment.TenantId, ct);
        if (subscription is null || subscription.PricingPlanId != plan.Id)
        {
            logger.LogWarning(
                "Refunded payment {PaymentId} was for {PlanCode}, which is no longer the current plan of {TenantId}. Review it by hand.",
                payment.Id, plan.PlanCode, payment.TenantId);
            return;
        }

        subscription.ReversePayment(payment.Quantity, now);
    }

    public async Task DeliverAsync(Guid tenantId, CancellationToken ct = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var subscription = await FindSubscriptionAsync(tenantId, ct);
        if (subscription is { VipSyncPending: true })
        {
            await TryDeliverAsync(() => SyncVipAsync(subscription, ct), "VIP badge", subscription.Id);
        }

        var paymentIds = await UndeliveredBoosts().Where(t => t.TenantId == tenantId).Select(t => t.Id).Take(BatchSize).ToListAsync(ct);
        foreach (var paymentId in paymentIds)
        {
            await TryDeliverAsync(() => SyncBoostAsync(paymentId, ct), "Launch Boost", paymentId);
        }
    }

    public async Task<int> RunMaintenanceAsync(CancellationToken ct = default)
    {
        tenantContext.SetSystemWorkerContext("billing-maintenance");
        var now = clock.UtcNow;

        var dueIds = await db.TenantSubscriptions.AsNoTracking()
            .Where(s => s.Status == SubscriptionStatus.Active && s.CurrentPeriodEndUtc <= now)
            .OrderBy(s => s.CurrentPeriodEndUtc)
            .Select(s => s.Id)
            .Take(BatchSize)
            .ToListAsync(ct);
        foreach (var id in dueIds)
        {
            await TryDeliverAsync(() => ExpireAsync(id, now, ct), "Subscription expiry", id);
        }

        var vipTenants = await db.TenantSubscriptions.AsNoTracking()
            .Where(s => s.VipSyncPending)
            .OrderBy(s => s.UpdatedAtUtc)
            .Select(s => s.TenantId)
            .Take(BatchSize)
            .ToListAsync(ct);
        var boostTenants = await UndeliveredBoosts().OrderBy(t => t.UpdatedAtUtc).Select(t => t.TenantId).Take(BatchSize).ToListAsync(ct);
        var pendingTenants = vipTenants.Union(boostTenants).ToList();
        foreach (var tenantId in pendingTenants)
        {
            await DeliverAsync(tenantId, ct);
        }

        return dueIds.Count + pendingTenants.Count;
    }

    private async Task ApplyPlanAsync(PaymentTransaction payment, PricingPlan plan, DateTime now, CancellationToken ct)
    {
        var subscription = await FindSubscriptionAsync(payment.TenantId, ct);
        if (subscription is null)
        {
            db.TenantSubscriptions.Add(TenantSubscription.ActivateNew(
                payment.TenantId, plan.Id, plan.PlanCode, payment.RegionCode, payment.CurrencyCode,
                payment.UnitPrice, now, now.AddMonths(payment.Quantity), plan.GrantsPlatformVip));
            return;
        }

        subscription.ApplyPayment(
            plan.Id, plan.PlanCode, payment.RegionCode, payment.CurrencyCode,
            payment.UnitPrice, plan.GrantsPlatformVip, payment.Quantity, now);
    }

    private async Task ExpireAsync(Guid subscriptionId, DateTime now, CancellationToken ct)
    {
        var subscription = await db.TenantSubscriptions.FirstAsync(s => s.Id == subscriptionId, ct);
        if (subscription.IsActiveAt(now))
        {
            return;
        }

        subscription.Expire(now);
        db.AddAuditEntry(clock, new AuditEntry(
            "Billing.SubscriptionExpired",
            nameof(TenantSubscription),
            subscription.Id.ToString(),
            OverrideTenantId: subscription.TenantId,
            OverrideActorType: ActorType.SystemWorker,
            NewValuesJson: AuditJson.Serialize(new { subscription.PlanCode, subscription.CurrentPeriodEndUtc })));
        await db.SaveChangesAsync(ct);
    }

    private async Task SyncVipAsync(TenantSubscription subscription, CancellationToken ct)
    {
        var shouldBeVip = subscription.ShouldBePlatformVip;
        var updated = await vipBridge.SetBrokeragePlatformVipAsync(
            subscription.TenantId,
            shouldBeVip,
            $"Subscription {subscription.PlanCode} is {subscription.Status}.",
            ct);
        if (!updated)
        {
            logger.LogError("VIP badge of company {TenantId} could not be set: brokerage not found.", subscription.TenantId);
            return;
        }

        subscription.MarkVipSynced();
        await db.SaveChangesAsync(ct);
    }

    private async Task SyncBoostAsync(Guid paymentId, CancellationToken ct)
    {
        var payment = await db.PaymentTransactions.IgnoreQueryFilters().FirstAsync(t => t.Id == paymentId, ct);
        if (payment.Status == PaymentTransactionStatus.Refunded)
        {
            await boosts.EndCampaignAsync(payment.Id, ct);
            payment.MarkBoostWithdrawn(clock.UtcNow);
        }
        else
        {
            var (days, pushes, pinnedPost) = BillingPlanCodes.LaunchBoosts[payment.PlanCode];
            await boosts.EnsureCampaignAsync(new PaidLaunchBoost(
                payment.Id, payment.TenantId, payment.TargetProjectId!.Value,
                payment.CreatedByUserId ?? Guid.Empty, days, pushes, pinnedPost), ct);
            payment.MarkBoostDelivered(clock.UtcNow);
        }

        await db.SaveChangesAsync(ct);
    }

    /// <summary>One customer's failure must not stop the others, and must not fail a payment that is already saved.</summary>
    private async Task TryDeliverAsync(Func<Task> deliver, string what, Guid id)
    {
        try
        {
            await deliver();
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            db.ChangeTracker.Clear();
            logger.LogError(ex, "{Delivery} failed for {Id}. The maintenance job tries again.", what, id);
        }
    }

    private IQueryable<PaymentTransaction> UndeliveredBoosts()
        => db.PaymentTransactions.IgnoreQueryFilters().Where(t => !t.IsDeleted && t.TargetProjectId != null
            && ((t.Status == PaymentTransactionStatus.Succeeded && t.BoostDeliveredAtUtc == null)
                || (t.Status == PaymentTransactionStatus.Refunded && t.BoostDeliveredAtUtc != null)));

    private Task<TenantSubscription?> FindSubscriptionAsync(Guid tenantId, CancellationToken ct)
        => db.TenantSubscriptions.IgnoreQueryFilters().FirstOrDefaultAsync(s => !s.IsDeleted && s.TenantId == tenantId, ct);

    private Task<TenantAiUsage?> FindAiUsageAsync(Guid tenantId, CancellationToken ct)
        => db.TenantAiUsages.IgnoreQueryFilters().FirstOrDefaultAsync(u => !u.IsDeleted && u.TenantId == tenantId, ct);
}

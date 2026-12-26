using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Billing.Application;

public interface IPlanAlertService
{
    /// <summary>Tells the owners of each company what its plan is about to run out of. Runs every ten minutes; each warning goes out once.</summary>
    Task<int> SendDueAsync(CancellationToken ct = default);
}

public sealed class PlanAlertService(
    BillingDbContext db,
    ICompanyUsageReportService usage,
    TenantContext tenantContext,
    IDateTimeProvider clock,
    ILogger<PlanAlertService> logger) : IPlanAlertService
{
    private const string PlanPage = "/portal/billing";

    public async Task<int> SendDueAsync(CancellationToken ct = default)
    {
        tenantContext.SetSystemWorkerContext("billing-plan-alerts");
        var now = clock.UtcNow;
        var due = (await usage.ListAllAsync(ct))
            .Select(row => (row.CompanyId, Notices: PlanAlertRules.For(row, now).ToList()))
            .Where(company => company.Notices.Count > 0)
            .ToList();

        var sent = 0;
        foreach (var (companyId, notices) in due)
        {
            try
            {
                sent += await SendAsync(companyId, notices, now, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // Another server may have sent the same warning. One company must not stop the others.
                db.ChangeTracker.Clear();
                logger.LogWarning(ex, "Plan alerts of company {CompanyId} were not saved. The next run tries again.", companyId);
            }
        }

        return sent;
    }

    private async Task<int> SendAsync(Guid companyId, List<PlanAlertNotice> notices, DateTime now, CancellationToken ct)
    {
        var keys = notices.SelectMany(notice => notice.Keys).ToList();
        var known = await db.PlanAlerts.AsNoTracking().IgnoreQueryFilters()
            .Where(alert => alert.TenantId == companyId && keys.Contains(alert.AlertKey))
            .Select(alert => alert.AlertKey)
            .ToHashSetAsync(ct);

        var sent = 0;
        foreach (var notice in notices.Where(notice => !known.Contains(notice.Keys[^1])))
        {
            db.PlanAlerts.AddRange(notice.Keys.Where(key => !known.Contains(key)).Select(key => PlanAlert.Create(companyId, key, now)));
            db.AddOutboxEvent(new CompanyOwnerNoticeDomainEvent(
                Guid.CreateVersion7(), now, companyId, notice.TitleEn, notice.TitleAr, notice.BodyEn, notice.BodyAr, PlanPage), companyId);
            sent++;
        }

        // The record and the message are saved together, so neither exists without the other.
        await db.SaveChangesAsync(ct);
        db.ChangeTracker.Clear();
        return sent;
    }
}

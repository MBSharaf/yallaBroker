using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;

namespace Platform.Modules.Crm.Application;

/// <summary>
/// Reminds a developer about clients and offered deals that still wait, reminds employees about their follow-ups, and ends holds that are over.
/// Two servers may run it at once: the rows carry a concurrency token, so only one of them saves a reminder.
/// </summary>
public sealed class CrmReminders(CrmDbContext db, ICatalogUnitLifecycleWriter catalogWriter, TenantContext tenant, IDateTimeProvider clock)
{
    private const int BatchSize = 200;
    private static readonly TimeSpan UnansweredHoldLife = TimeSpan.FromDays(7);

    public async Task<int> SendDueAsync(CancellationToken ct = default)
    {
        tenant.SetSystemWorkerContext("crm-reminders");
        var now = clock.UtcNow;
        var sent = await RemindDevelopersAsync(now, ct) + await RemindAboutDealsAsync(now, ct) + await RemindEmployeesAsync(now, ct);
        await db.SaveChangesAsync(ct);
        return sent + await EndHoldsAsync(now, ct);
    }

    private async Task<int> RemindDevelopersAsync(DateTime now, CancellationToken ct)
    {
        var leads = await db.Leads.Where(l => l.RemindDeveloperAtUtc != null && l.RemindDeveloperAtUtc <= now)
            .OrderBy(l => l.RemindDeveloperAtUtc).Take(BatchSize).ToListAsync(ct);
        foreach (var lead in leads)
        {
            var isOver = lead.ResponseDueAtUtc <= now;
            lead.MarkDeveloperReminded(now);
            db.AddOutboxEvent(new CrmNotificationOutboxDomainEvent(new CrmNotificationOutboxPayload(
                Guid.CreateVersion7(), now, CrmNotificationKind.NewActivity, lead.DeveloperTenantId, lead.BrokerageTenantId,
                TargetUserId: lead.AssignedEmployeeUserId, TargetTenantId: lead.DeveloperTenantId,
                NotifyDeveloperLeadTeam: !lead.AssignedEmployeeUserId.HasValue, IsHighPriority: true,
                TitleEn: $"Client {lead.ReferenceCode} still waits for your answer",
                TitleAr: $"العميل {lead.ReferenceCode} لسه مستني ردك",
                BodyEn: $"{lead.BrokerageName} registered {lead.CustomerFullName}, and {TimeLeftEn(isOver)}.",
                BodyAr: $"{lead.BrokerageName} سجلت {lead.CustomerFullName}، و{TimeLeftAr(isOver)}.",
                DeepLink: $"/portal/crm/leads/{lead.Id}", EntityType: nameof(Lead), EntityId: lead.Id)), lead.DeveloperTenantId);
        }

        return leads.Count;
    }

    private async Task<int> RemindAboutDealsAsync(DateTime now, CancellationToken ct)
    {
        var deals = await db.Deals.Where(d => d.RemindDeveloperAtUtc != null && d.RemindDeveloperAtUtc <= now)
            .OrderBy(d => d.RemindDeveloperAtUtc).Take(BatchSize).ToListAsync(ct);
        foreach (var deal in deals)
        {
            var isOver = deal.ResponseDueAtUtc <= now;
            deal.MarkDeveloperReminded(now);
            db.AddOutboxEvent(new CrmNotificationOutboxDomainEvent(new CrmNotificationOutboxPayload(
                Guid.CreateVersion7(), now, CrmNotificationKind.NewActivity, deal.DeveloperTenantId, deal.BrokerageTenantId,
                TargetUserId: deal.ResponsibleEmployeeUserId, TargetTenantId: deal.DeveloperTenantId,
                NotifyDeveloperLeadTeam: !deal.ResponsibleEmployeeUserId.HasValue, IsHighPriority: true,
                TitleEn: $"Deal {deal.DealReference} still waits for your answer",
                TitleAr: $"الصفقة {deal.DealReference} لسه مستنية ردك",
                BodyEn: $"{deal.BrokerageName} offered it for {deal.CustomerFullName}, and {TimeLeftEn(isOver)}.",
                BodyAr: $"{deal.BrokerageName} قدمتها للعميل {deal.CustomerFullName}، و{TimeLeftAr(isOver)}.",
                DeepLink: $"/portal/crm/deals/{deal.Id}", EntityType: nameof(Deal), EntityId: deal.Id)), deal.DeveloperTenantId);
        }

        return deals.Count;
    }

    private static string TimeLeftEn(bool isOver) => isOver ? "the time to answer is over" : "the time to answer is almost over";

    private static string TimeLeftAr(bool isOver) => isOver ? "مهلة الرد خلصت" : "مهلة الرد قربت تخلص";

    private async Task<int> RemindEmployeesAsync(DateTime now, CancellationToken ct)
    {
        var due = await db.FollowUps.Where(f => f.DoneAtUtc == null && f.RemindedAtUtc == null && f.DueAtUtc <= now)
            .OrderBy(f => f.DueAtUtc).Take(BatchSize).ToListAsync(ct);
        var leadIds = due.Select(f => f.LeadId).ToList();
        var developers = await db.Leads.AsNoTracking().Where(l => leadIds.Contains(l.Id))
            .ToDictionaryAsync(l => l.Id, l => l.DeveloperTenantId, ct);
        foreach (var followUp in due)
        {
            followUp.MarkReminded(now);
            var developerId = developers.GetValueOrDefault(followUp.LeadId);
            db.AddOutboxEvent(new CrmNotificationOutboxDomainEvent(new CrmNotificationOutboxPayload(
                Guid.CreateVersion7(), now, CrmNotificationKind.NewActivity, developerId, followUp.TenantId,
                TargetUserId: followUp.AssignedUserId, TargetTenantId: followUp.TenantId, NotifyDeveloperLeadTeam: false, IsHighPriority: true,
                TitleEn: $"Reminder: {followUp.CustomerFullName}", TitleAr: $"تذكير: {followUp.CustomerFullName}",
                BodyEn: followUp.Title, BodyAr: followUp.Title,
                DeepLink: followUp.TenantId == developerId ? $"/portal/crm/leads/{followUp.LeadId}" : $"/portal/pipeline?leadId={followUp.LeadId}",
                EntityType: nameof(LeadFollowUp), EntityId: followUp.Id)), followUp.TenantId);
        }

        return due.Count;
    }

    private async Task<int> EndHoldsAsync(DateTime now, CancellationToken ct)
    {
        var unansweredBefore = now - UnansweredHoldLife;
        var over = await db.UnitHolds
            .Where(h => (h.Status == UnitHoldStatus.Active && h.EndsAtUtc <= now) || (h.Status == UnitHoldStatus.Requested && h.CreatedAtUtc <= unansweredBefore))
            .Take(BatchSize).ToListAsync(ct);
        var toFree = over.Where(h => h.Status == UnitHoldStatus.Active).ToList();
        foreach (var hold in over)
        {
            hold.End(now);
            db.AddAuditEntry(clock, new AuditEntry("UNIT_HOLD_ENDED", nameof(UnitHold), hold.Id.ToString(), OverrideTenantId: hold.DeveloperTenantId));
            foreach (var toDeveloper in new[] { true, false })
            {
                db.AddOutboxEvent(UnitHoldMessages.For(hold, toDeveloper,
                    $"Hold on unit {hold.UnitCode} ended", $"حجز الوحدة {hold.UnitCode} خلص",
                    $"{hold.BrokerageName}, {hold.ProjectName}.", $"{hold.BrokerageName}، {hold.ProjectName}.", now), hold.DeveloperTenantId);
            }
        }

        await db.SaveChangesAsync(ct);
        foreach (var hold in toFree)
        {
            await UnitHoldService.FreeUnitAsync(catalogWriter, hold, ct);
        }

        return over.Count;
    }
}

public sealed class CrmRemindersWorker(IServiceScopeFactory scopes, ILogger<CrmRemindersWorker> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<CrmReminders>().SendDueAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // The database may be restarting, or another server saved the same row. The next tick tries again.
                logger.LogError(ex, "Sending client reminders failed");
            }
        }
    }
}

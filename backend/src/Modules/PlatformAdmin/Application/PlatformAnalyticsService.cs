using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.PlatformAdmin.Application;

public interface IPlatformAnalyticsService
{
    Task<PlatformAnalyticsOverviewDto> GetOverviewAsync(CancellationToken ct = default);
}

/// <summary>
/// Live Platform Analytics aggregator (100% live DB counts across all modules — ZERO mock data).
/// </summary>
public sealed class PlatformAnalyticsService(
    IPlatformAdminStaffBridge identityMetrics,
    ICatalogAdminBridge catalogMetrics,
    IMarketplaceAdminMetricsReader marketplaceMetrics,
    IChatAdminBridge chatMetrics,
    ICrmPlatformMetricsReader crmMetrics,
    PlatformDbContext platformDb,
    ISupportQueueService support,
    IDateTimeProvider clock) : IPlatformAnalyticsService
{
    public async Task<PlatformAnalyticsOverviewDto> GetOverviewAsync(CancellationToken ct = default)
    {
        var now = clock.UtcNow;

        var id = await identityMetrics.GetIdentityAnalyticsSnapshotAsync(ct);
        var cat = await catalogMetrics.GetCatalogPlatformMetricsAsync(ct);
        var mkt = await marketplaceMetrics.GetMarketplacePlatformMetricsAsync(ct);
        var chat = await chatMetrics.GetChatPlatformMetricsAsync(ct);
        var crm = await crmMetrics.GetCrmPlatformMetricsAsync(ct);

        var outboxPending = await platformDb.OutboxMessages.AsNoTracking()
            .CountAsync(m => m.Status == OutboxMessageStatus.Pending || m.Status == OutboxMessageStatus.Processing, ct);
        var outboxFailed = await platformDb.OutboxMessages.AsNoTracking()
            .CountAsync(m => m.Status == OutboxMessageStatus.Failed || m.Status == OutboxMessageStatus.DeadLetter, ct);

        var sevenDaysAgo = now.Date.AddDays(-6);
        var recentAudits = await platformDb.AuditLogs.AsNoTracking()
            .Where(a => a.TimestampUtc >= sevenDaysAgo)
            .GroupBy(a => new { a.TimestampUtc.Date, a.ActorType })
            .Select(g => new { g.Key.Date, g.Key.ActorType, Count = g.Count() })
            .ToListAsync(ct);

        var series = new List<DailyActivityPointDto>(7);
        for (var i = 0; i < 7; i++)
        {
            var day = DateOnly.FromDateTime(sevenDaysAgo.AddDays(i));
            var dayStart = day.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            var dayEvents = recentAudits.Where(a => a.Date == dayStart).ToList();
            series.Add(new DailyActivityPointDto(
                day,
                AuditEventsCount: dayEvents.Sum(a => a.Count),
                AdminActionsCount: dayEvents.Where(a => a.ActorType == ActorType.PlatformAdmin).Sum(a => a.Count)));
        }

        var overallCtr = mkt.TotalCampaignImpressions <= 0
            ? 0m
            : Math.Round((decimal)mkt.TotalCampaignClicks * 100m / mkt.TotalCampaignImpressions, 2, MidpointRounding.AwayFromZero);

        return new PlatformAnalyticsOverviewDto(
            TotalCompanies: id.TotalCompanies,
            ActiveDevelopers: id.ActiveDevelopers,
            ActiveBrokerages: id.ActiveBrokerages,
            PendingCompanies: id.PendingCompanies,
            UnderReviewCompanies: id.UnderReviewCompanies,
            SuspendedCompanies: id.SuspendedCompanies,
            PlatformVipBrokerages: id.PlatformVipBrokerages,
            TotalCompanyEmployees: id.TotalCompanyEmployees,
            ActiveBrokers: id.ActiveBrokers,
            ActivePlatformAdmins: id.ActivePlatformAdmins,
            PublishedProjects: cat.PublishedProjects,
            DraftProjects: cat.DraftProjects,
            PublishedUnits: cat.PublishedUnits,
            AvailableUnits: cat.AvailableUnits,
            ReservedUnits: cat.ReservedUnits,
            SoldUnits: cat.SoldUnits,
            PublishedPosts: cat.PublishedPosts,
            ActiveCommunities: mkt.ActiveCommunities,
            ActiveCampaigns: mkt.ActiveCampaigns,
            ScheduledCampaigns: mkt.ScheduledCampaigns,
            TotalCampaignImpressions: mkt.TotalCampaignImpressions,
            TotalCampaignClicks: mkt.TotalCampaignClicks,
            OverallCampaignCtrPercent: overallCtr,
            ActiveConversations: chat.ActiveConversations,
            AiActiveConversations: chat.AiActiveConversations,
            HumanActiveConversations: chat.HumanActiveConversations,
            WaitingForHumanConversations: chat.WaitingForHumanConversations,
            TotalLeads: crm.TotalLeads,
            ActiveLeads: crm.ActiveLeads,
            TotalDeals: crm.TotalDeals,
            ClosedSoldDeals: crm.ClosedSoldDeals,
            FailedWebhooksDlqCount: chat.FailedWebhooksDlqCount,
            RetryingWebhooksCount: chat.RetryingWebhooksCount,
            PendingOutboxCount: outboxPending,
            FailedOutboxCount: outboxFailed,
            Last7DaysActivity: series,
            GeneratedAtUtc: now,
            OpenSupportTickets: await support.CountOpenAsync(ct));
    }
}

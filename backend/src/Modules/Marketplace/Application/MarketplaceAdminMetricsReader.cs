using Microsoft.EntityFrameworkCore;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.Marketplace.Application;

public sealed class MarketplaceAdminMetricsReader(MarketplaceDbContext db) : IMarketplaceAdminMetricsReader
{
    public async Task<MarketplacePlatformMetrics> GetMarketplacePlatformMetricsAsync(CancellationToken cancellationToken = default)
    {
        var activeCommunities = await db.Communities.AsNoTracking()
            .CountAsync(c => c.IsActive && !c.IsArchived, cancellationToken);

        var campaignStatuses = await db.SponsoredCampaigns.AsNoTracking()
            .Select(c => c.Status)
            .ToListAsync(cancellationToken);

        var stats = await db.SponsoredCampaignDailyStats.AsNoTracking()
            .GroupBy(_ => 1)
            .Select(g => new
            {
                Impressions = g.Sum(x => x.Impressions),
                Clicks = g.Sum(x => x.Clicks)
            })
            .FirstOrDefaultAsync(cancellationToken);

        return new MarketplacePlatformMetrics(
            ActiveCommunities: activeCommunities,
            ActiveCampaigns: campaignStatuses.Count(s => s == SponsoredCampaignStatus.Active),
            ScheduledCampaigns: campaignStatuses.Count(s => s == SponsoredCampaignStatus.Scheduled),
            TotalCampaignImpressions: stats?.Impressions ?? 0,
            TotalCampaignClicks: stats?.Clicks ?? 0);
    }
}

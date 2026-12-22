using Microsoft.EntityFrameworkCore;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Marketplace.Application;

/// <summary>What the developer who bought an advert may know about it.</summary>
public sealed record DeveloperCampaignDto(
    Guid Id,
    Guid ProjectId,
    string? ProjectName,
    SponsoredCampaignStatus Status,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc,
    long TotalImpressions,
    long TotalClicks,
    int IncludedPushes,
    bool IncludesPinnedPost,
    Guid? PaymentTransactionId,
    IReadOnlyList<SponsoredCampaignDailyPoint> DailySeries);

public interface IDeveloperCampaignService
{
    Task<IReadOnlyList<DeveloperCampaignDto>> ListMineAsync(CancellationToken ct = default);
}

public sealed class DeveloperCampaignService(
    MarketplaceDbContext db,
    IMarketplaceCatalogReader catalog,
    ITenantContext caller) : IDeveloperCampaignService
{
    private const int MaxListed = 50;

    public async Task<IReadOnlyList<DeveloperCampaignDto>> ListMineAsync(CancellationToken ct = default)
    {
        if (caller is not { TenantId: { } tenantId, CompanyType: CompanyType.Developer })
        {
            return [];
        }

        var campaigns = await db.SponsoredCampaigns.AsNoTracking()
            .Where(c => c.DeveloperTenantId == tenantId)
            .OrderByDescending(c => c.StartsAtUtc)
            .Take(MaxListed)
            .ToListAsync(ct);
        var ids = campaigns.Select(c => c.Id).ToArray();
        var stats = (await db.SponsoredCampaignDailyStats.AsNoTracking()
                .Where(s => ids.Contains(s.CampaignId))
                .OrderBy(s => s.StatDateUtc)
                .ToListAsync(ct))
            .ToLookup(s => s.CampaignId);

        var names = new Dictionary<Guid, string?>();
        foreach (var projectId in campaigns.Select(c => c.TargetId).Distinct())
        {
            names[projectId] = (await catalog.GetSponsorableProjectInfoAsync(projectId, ct))?.Name;
        }

        return campaigns.Select(c =>
        {
            var days = stats[c.Id].ToList();
            return new DeveloperCampaignDto(
                c.Id, c.TargetId, names[c.TargetId], c.Status, c.StartsAtUtc, c.EndsAtUtc,
                days.Sum(d => d.Impressions), days.Sum(d => d.Clicks),
                c.IncludedPushes, c.IncludesPinnedPost, c.PaymentTransactionId,
                days.Select(d => new SponsoredCampaignDailyPoint(d.StatDateUtc, d.Impressions, d.Clicks, SponsoredSlotService.ComputeCtr(d.Impressions, d.Clicks))).ToList());
        }).ToList();
    }
}

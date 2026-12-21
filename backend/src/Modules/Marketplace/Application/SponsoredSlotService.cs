using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Marketplace.Application;

public interface ISponsoredSlotService
{
    Task<IReadOnlyList<SponsoredSlotDto>> GetActiveFeaturedSlotsAsync(CancellationToken ct = default);
    Task RecordImpressionAsync(Guid campaignId, CancellationToken ct = default);
    Task RecordClickAsync(Guid campaignId, CancellationToken ct = default);
    Task<int> ExpireDueCampaignsAsync(CancellationToken ct = default);
    Task<PagedResult<SponsoredCampaignAdminDto>> ListForAdminAsync(int page, int pageSize, CancellationToken ct = default);
    Task<Result<SponsoredCampaignAdminDto>> CreateAsync(CreateSponsoredCampaignRequest request, CancellationToken ct = default);
    Task<Result<SponsoredCampaignAdminDto>> UpdateStatusAsync(Guid campaignId, UpdateCampaignStatusRequest request, CancellationToken ct = default);
}

public sealed class SponsoredSlotService(
    MarketplaceDbContext db,
    IMarketplaceCatalogReader catalog,
    ITenantContext tenantContext,
    IDateTimeProvider clock,
    ILogger<SponsoredSlotService> logger) : ISponsoredSlotService
{
    public async Task<IReadOnlyList<SponsoredSlotDto>> GetActiveFeaturedSlotsAsync(CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        var active = await db.SponsoredCampaigns.AsNoTracking()
            .Where(c => c.Status == SponsoredCampaignStatus.Active && c.StartsAtUtc <= now && c.EndsAtUtc > now)
            .OrderByDescending(c => c.StartsAtUtc)
            .Take(10)
            .Select(c => new
            {
                c.Id, c.TargetType, c.TargetId, c.BadgeLabelEn, c.BadgeLabelAr, c.EndsAtUtc
            })
            .ToListAsync(ct);

        if (active.Count == 0)
        {
            return [];
        }

        var projectIds = active.Select(a => a.TargetId).Distinct().ToArray();
        var visibleProjects = await catalog.GetProjectsByIdsAsync(projectIds, ct);
        var projectMap = visibleProjects.ToDictionary(p => p.Id);

        var slots = new List<SponsoredSlotDto>(active.Count);
        foreach (var campaign in active)
        {
            if (projectMap.TryGetValue(campaign.TargetId, out var project))
            {
                slots.Add(new SponsoredSlotDto(
                    campaign.Id, campaign.TargetType, campaign.BadgeLabelEn, campaign.BadgeLabelAr, campaign.EndsAtUtc, project));
            }
        }

        return slots;
    }

    public Task RecordImpressionAsync(Guid campaignId, CancellationToken ct = default)
        => IncrementDailyStatAsync(campaignId, impressionDelta: 1, clickDelta: 0, ct);

    public Task RecordClickAsync(Guid campaignId, CancellationToken ct = default)
        => IncrementDailyStatAsync(campaignId, impressionDelta: 0, clickDelta: 1, ct);

    public async Task<int> ExpireDueCampaignsAsync(CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        var expired = await db.SponsoredCampaigns
            .Where(c => (c.Status == SponsoredCampaignStatus.Active || c.Status == SponsoredCampaignStatus.Scheduled) && c.EndsAtUtc <= now)
            .ToListAsync(ct);

        foreach (var campaign in expired)
        {
            campaign.End();
        }

        var expiredPins = await db.CommunityPosts
            .Where(cp => cp.IsPinned && cp.PinnedUntilUtc != null && cp.PinnedUntilUtc <= now)
            .ToListAsync(ct);

        foreach (var pin in expiredPins)
        {
            pin.SetPinned(false, null);
        }

        if (expired.Count > 0 || expiredPins.Count > 0)
        {
            await db.SaveChangesAsync(ct);
            logger.LogInformation("Expired {CampaignCount} sponsored campaigns and {PinCount} pinned community posts.", expired.Count, expiredPins.Count);
        }

        return expired.Count + expiredPins.Count;
    }

    public async Task<PagedResult<SponsoredCampaignAdminDto>> ListForAdminAsync(int page, int pageSize, CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var total = await db.SponsoredCampaigns.AsNoTracking().CountAsync(ct);
        var rows = await db.SponsoredCampaigns.AsNoTracking()
            .OrderByDescending(c => c.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new
            {
                c.Id, c.DeveloperTenantId, c.TargetType, c.TargetId, c.PinnedPostId, c.TargetCommunityId,
                c.BadgeLabelEn, c.BadgeLabelAr, c.StartsAtUtc, c.EndsAtUtc, c.Status, c.CreatedAtUtc
            })
            .ToListAsync(ct);

        var ids = rows.Select(r => r.Id).ToArray();
        var stats = ids.Length == 0
            ? new Dictionary<Guid, (long Impressions, long Clicks)>()
            : await db.SponsoredCampaignDailyStats.AsNoTracking()
                .Where(s => ids.Contains(s.CampaignId))
                .GroupBy(s => s.CampaignId)
                .Select(g => new { CampaignId = g.Key, Impressions = g.Sum(x => x.Impressions), Clicks = g.Sum(x => x.Clicks) })
                .ToDictionaryAsync(x => x.CampaignId, x => (x.Impressions, x.Clicks), ct);

        var items = rows.Select(r =>
        {
            var stat = stats.GetValueOrDefault(r.Id);
            return new SponsoredCampaignAdminDto(
                r.Id, r.DeveloperTenantId, r.TargetType, r.TargetId, r.PinnedPostId, r.TargetCommunityId,
                r.BadgeLabelEn, r.BadgeLabelAr, r.StartsAtUtc, r.EndsAtUtc, r.Status,
                stat.Impressions, stat.Clicks, r.CreatedAtUtc);
        }).ToList();

        return new PagedResult<SponsoredCampaignAdminDto>(items, total, page, pageSize);
    }

    public async Task<Result<SponsoredCampaignAdminDto>> CreateAsync(CreateSponsoredCampaignRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.UserId.HasValue)
        {
            return MarketplaceErrors.Forbidden;
        }

        // Security rule: NEVER promote Draft, Archived, MyVipPartnersOnly, or active EarlyAccess projects in public slots!
        var targetInfo = await catalog.GetSponsorableProjectInfoAsync(request.TargetId, ct);
        if (targetInfo is null || !targetInfo.IsPublished || !targetInfo.IsPublicOrSummaryOnly)
        {
            return MarketplaceErrors.CampaignTargetIneligible;
        }

        if (request.PinnedPostId.HasValue && !await catalog.IsPublishedPublicPostAsync(request.PinnedPostId.Value, ct))
        {
            return MarketplaceErrors.PinnedPostIneligible;
        }

        var campaign = SponsoredCampaign.Create(
            targetInfo.DeveloperTenantId,
            request.TargetType,
            request.TargetId,
            request.PinnedPostId,
            request.TargetCommunityId,
            request.BadgeLabelEn,
            request.BadgeLabelAr,
            request.StartsAtUtc,
            request.EndsAtUtc,
            tenantContext.UserId.Value);

        if (request.ActivateImmediately)
        {
            campaign.Activate();
        }

        db.SponsoredCampaigns.Add(campaign);

        // If a PinnedPostId + TargetCommunityId are specified, pin the post automatically for the exact campaign window
        if (request.ActivateImmediately && request.PinnedPostId.HasValue && request.TargetCommunityId.HasValue)
        {
            await UpsertPinnedPostAsync(request.TargetCommunityId.Value, request.PinnedPostId.Value, targetInfo.DeveloperTenantId, request.EndsAtUtc, ct);
        }

        db.AddAuditEntry(clock, new AuditEntry(
            "SponsoredCampaign.Created",
            nameof(SponsoredCampaign),
            campaign.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new
            {
                campaign.DeveloperTenantId, campaign.TargetId, campaign.StartsAtUtc, campaign.EndsAtUtc, campaign.Status
            })));

        await db.SaveChangesAsync(ct);

        return new SponsoredCampaignAdminDto(
            campaign.Id, campaign.DeveloperTenantId, campaign.TargetType, campaign.TargetId, campaign.PinnedPostId,
            campaign.TargetCommunityId, campaign.BadgeLabelEn, campaign.BadgeLabelAr, campaign.StartsAtUtc,
            campaign.EndsAtUtc, campaign.Status, 0, 0, campaign.CreatedAtUtc);
    }

    public async Task<Result<SponsoredCampaignAdminDto>> UpdateStatusAsync(Guid campaignId, UpdateCampaignStatusRequest request, CancellationToken ct = default)
    {
        var campaign = await db.SponsoredCampaigns.FirstOrDefaultAsync(c => c.Id == campaignId, ct);
        if (campaign is null)
        {
            return MarketplaceErrors.CampaignNotFound;
        }

        var prevStatus = campaign.Status;
        switch (request.Status)
        {
            case SponsoredCampaignStatus.Active:
                campaign.Activate();
                if (campaign.PinnedPostId.HasValue && campaign.TargetCommunityId.HasValue)
                {
                    await UpsertPinnedPostAsync(campaign.TargetCommunityId.Value, campaign.PinnedPostId.Value, campaign.DeveloperTenantId, campaign.EndsAtUtc, ct);
                }
                break;
            case SponsoredCampaignStatus.Paused:
                campaign.Pause();
                await UnpinCampaignPostAsync(campaign, ct);
                break;
            case SponsoredCampaignStatus.Ended:
                campaign.End();
                await UnpinCampaignPostAsync(campaign, ct);
                break;
            default:
                return Error.Validation("INVALID_CAMPAIGN_STATUS", "Target campaign status must be Active, Paused, or Ended.");
        }

        db.AddAuditEntry(clock, new AuditEntry(
            "SponsoredCampaign.StatusUpdated",
            nameof(SponsoredCampaign),
            campaign.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { Status = prevStatus }),
            NewValuesJson: AuditJson.Serialize(new { campaign.Status })));

        await db.SaveChangesAsync(ct);

        var totals = await db.SponsoredCampaignDailyStats.AsNoTracking()
            .Where(s => s.CampaignId == campaign.Id)
            .GroupBy(s => s.CampaignId)
            .Select(g => new { Impressions = g.Sum(x => x.Impressions), Clicks = g.Sum(x => x.Clicks) })
            .FirstOrDefaultAsync(ct);

        return new SponsoredCampaignAdminDto(
            campaign.Id, campaign.DeveloperTenantId, campaign.TargetType, campaign.TargetId, campaign.PinnedPostId,
            campaign.TargetCommunityId, campaign.BadgeLabelEn, campaign.BadgeLabelAr, campaign.StartsAtUtc,
            campaign.EndsAtUtc, campaign.Status, totals?.Impressions ?? 0, totals?.Clicks ?? 0, campaign.CreatedAtUtc);
    }

    private async Task UpsertPinnedPostAsync(Guid communityId, Guid postId, Guid developerTenantId, DateTime endsAtUtc, CancellationToken ct)
    {
        var link = await db.CommunityPosts.FirstOrDefaultAsync(cp => cp.CommunityId == communityId && cp.PostId == postId, ct);
        if (link is null)
        {
            link = CommunityPost.Create(communityId, postId, developerTenantId, tenantContext.UserId, clock.UtcNow);
            db.CommunityPosts.Add(link);
        }
        link.SetPinned(true, endsAtUtc);
    }

    private async Task UnpinCampaignPostAsync(SponsoredCampaign campaign, CancellationToken ct)
    {
        if (!campaign.PinnedPostId.HasValue || !campaign.TargetCommunityId.HasValue)
        {
            return;
        }

        var link = await db.CommunityPosts.FirstOrDefaultAsync(
            cp => cp.CommunityId == campaign.TargetCommunityId.Value && cp.PostId == campaign.PinnedPostId.Value, ct);
        link?.SetPinned(false, null);
    }

    private async Task IncrementDailyStatAsync(Guid campaignId, long impressionDelta, long clickDelta, CancellationToken ct)
    {
        var now = clock.UtcNow;
        var isActive = await db.SponsoredCampaigns.AsNoTracking()
            .AnyAsync(c => c.Id == campaignId && c.Status == SponsoredCampaignStatus.Active && c.StartsAtUtc <= now && c.EndsAtUtc > now, ct);

        if (!isActive)
        {
            return;
        }

        var today = DateOnly.FromDateTime(now);
        var updated = await db.SponsoredCampaignDailyStats
            .Where(s => s.CampaignId == campaignId && s.StatDateUtc == today)
            .ExecuteUpdateAsync(
                s => s
                    .SetProperty(x => x.Impressions, x => x.Impressions + impressionDelta)
                    .SetProperty(x => x.Clicks, x => x.Clicks + clickDelta),
                ct);

        if (updated == 0)
        {
            db.SponsoredCampaignDailyStats.Add(SponsoredCampaignDailyStat.Create(campaignId, today, impressionDelta, clickDelta));
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                // Concurrent first-insert race for today's bucket: retry atomic increment cleanly.
                db.ChangeTracker.Clear();
                await db.SponsoredCampaignDailyStats
                    .Where(s => s.CampaignId == campaignId && s.StatDateUtc == today)
                    .ExecuteUpdateAsync(
                        s => s
                            .SetProperty(x => x.Impressions, x => x.Impressions + impressionDelta)
                            .SetProperty(x => x.Clicks, x => x.Clicks + clickDelta),
                        ct);
            }
        }
    }
}

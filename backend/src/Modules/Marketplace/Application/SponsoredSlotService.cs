using System.Globalization;
using System.Text;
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
    Task<PagedResult<SponsoredCampaignAdminDto>> ListForAdminAsync(int page, int pageSize, SponsoredCampaignStatus? status = null, CancellationToken ct = default);
    Task<Result<SponsoredCampaignAdminDto>> CreateAsync(CreateSponsoredCampaignRequest request, CancellationToken ct = default);
    Task<Result<SponsoredCampaignAdminDto>> UpdateAsync(Guid campaignId, UpdateSponsoredCampaignRequest request, CancellationToken ct = default);
    Task<Result<SponsoredCampaignAdminDto>> UpdateStatusAsync(Guid campaignId, UpdateCampaignStatusRequest request, CancellationToken ct = default);
    Task<Result<SponsoredCampaignAnalyticsDto>> GetAnalyticsAsync(Guid campaignId, CancellationToken ct = default);
    Task<Result<(string FileName, string CsvContent)>> ExportAnalyticsCsvAsync(Guid campaignId, CancellationToken ct = default);
}

public sealed class SponsoredSlotService(
    MarketplaceDbContext db,
    IMarketplaceCatalogReader catalog,
    ICompanyDirectory companies,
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

        // 1. Auto-activate due Scheduled campaigns (after re-verifying sponsorability & approved developer!)
        var dueToActivate = await db.SponsoredCampaigns
            .Where(c => c.Status == SponsoredCampaignStatus.Scheduled && c.StartsAtUtc <= now && c.EndsAtUtc > now)
            .ToListAsync(ct);

        var activatedCount = 0;
        foreach (var campaign in dueToActivate)
        {
            var info = await catalog.GetSponsorableProjectInfoAsync(campaign.TargetId, ct);
            if (info is null || !info.IsDeveloperApproved || !info.IsPublished || !info.IsPublicOrSummaryOnly)
            {
                campaign.Pause();
                continue;
            }

            campaign.Activate();
            activatedCount++;
            if (campaign.PinnedPostId.HasValue && campaign.TargetCommunityId.HasValue)
            {
                await UpsertPinnedPostAsync(campaign.TargetCommunityId.Value, campaign.PinnedPostId.Value, campaign.DeveloperTenantId, campaign.EndsAtUtc, ct);
            }
        }

        // 2. Auto-expire due Active/Scheduled campaigns and unpin posts
        var expired = await db.SponsoredCampaigns
            .Where(c => (c.Status == SponsoredCampaignStatus.Active || c.Status == SponsoredCampaignStatus.Scheduled) && c.EndsAtUtc <= now)
            .ToListAsync(ct);

        foreach (var campaign in expired)
        {
            campaign.End();
            await UnpinCampaignPostAsync(campaign, ct);
        }

        var expiredPins = await db.CommunityPosts
            .Where(cp => cp.IsPinned && cp.PinnedUntilUtc != null && cp.PinnedUntilUtc <= now)
            .ToListAsync(ct);

        foreach (var pin in expiredPins)
        {
            pin.SetPinned(false, null);
        }

        if (activatedCount > 0 || dueToActivate.Count > 0 || expired.Count > 0 || expiredPins.Count > 0)
        {
            await db.SaveChangesAsync(ct);
            logger.LogInformation(
                "Campaign lifecycle sync: activated {ActivatedCount}, expired {CampaignCount}, unpinned {PinCount}.",
                activatedCount, expired.Count, expiredPins.Count);
        }

        return activatedCount + expired.Count + expiredPins.Count;
    }

    public async Task<PagedResult<SponsoredCampaignAdminDto>> ListForAdminAsync(
        int page,
        int pageSize,
        SponsoredCampaignStatus? status = null,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.SponsoredCampaigns.AsNoTracking();
        if (status.HasValue)
        {
            query = query.Where(c => c.Status == status.Value);
        }

        var total = await query.CountAsync(ct);
        var rows = await query
            .OrderByDescending(c => c.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new
            {
                c.Id, c.DeveloperTenantId, c.TargetType, c.TargetId, c.PinnedPostId, c.TargetCommunityId,
                c.BadgeLabelEn, c.BadgeLabelAr, c.StartsAtUtc, c.EndsAtUtc, c.Status, c.CreatedAtUtc, c.IncludedPushes, c.IncludesPinnedPost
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

        var devNames = new Dictionary<Guid, string>();
        var projNames = new Dictionary<Guid, string>();
        foreach (var devId in rows.Select(r => r.DeveloperTenantId).Distinct())
        {
            devNames[devId] = await companies.GetNameAsync(devId, ct) ?? "Developer";
        }
        foreach (var targetId in rows.Select(r => r.TargetId).Distinct())
        {
            var info = await catalog.GetSponsorableProjectInfoAsync(targetId, ct);
            if (info is not null)
            {
                projNames[targetId] = info.Name;
            }
        }

        var items = rows.Select(r =>
        {
            var stat = stats.GetValueOrDefault(r.Id);
            return new SponsoredCampaignAdminDto(
                r.Id, r.DeveloperTenantId, r.TargetType, r.TargetId, r.PinnedPostId, r.TargetCommunityId,
                r.BadgeLabelEn, r.BadgeLabelAr, r.StartsAtUtc, r.EndsAtUtc, r.Status,
                stat.Impressions, stat.Clicks, r.CreatedAtUtc,
                devNames.GetValueOrDefault(r.DeveloperTenantId),
                projNames.GetValueOrDefault(r.TargetId),
                ComputeCtr(stat.Impressions, stat.Clicks),
                r.IncludedPushes,
                r.IncludesPinnedPost);
        }).ToList();

        return new PagedResult<SponsoredCampaignAdminDto>(items, total, page, pageSize);
    }

    public async Task<Result<SponsoredCampaignAdminDto>> CreateAsync(CreateSponsoredCampaignRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.UserId.HasValue)
        {
            return MarketplaceErrors.Forbidden;
        }

        // Security rule: NEVER promote Draft, Archived, Suspended Developer, MyVipPartnersOnly, or active EarlyAccess projects!
        var targetInfo = await catalog.GetSponsorableProjectInfoAsync(request.TargetId, ct);
        if (targetInfo is null || !targetInfo.IsDeveloperApproved || !targetInfo.IsPublished || !targetInfo.IsPublicOrSummaryOnly)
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
        var devName = await companies.GetNameAsync(targetInfo.DeveloperTenantId, ct);

        return new SponsoredCampaignAdminDto(
            campaign.Id, campaign.DeveloperTenantId, campaign.TargetType, campaign.TargetId, campaign.PinnedPostId,
            campaign.TargetCommunityId, campaign.BadgeLabelEn, campaign.BadgeLabelAr, campaign.StartsAtUtc,
            campaign.EndsAtUtc, campaign.Status, 0, 0, campaign.CreatedAtUtc,
            devName, targetInfo.Name, 0m);
    }

    public async Task<Result<SponsoredCampaignAdminDto>> UpdateAsync(
        Guid campaignId,
        UpdateSponsoredCampaignRequest request,
        CancellationToken ct = default)
    {
        var campaign = await db.SponsoredCampaigns.FirstOrDefaultAsync(c => c.Id == campaignId, ct);
        if (campaign is null)
        {
            return MarketplaceErrors.CampaignNotFound;
        }

        if (campaign.Status == SponsoredCampaignStatus.Ended)
        {
            return Error.Conflict("CAMPAIGN_ENDED", "Cannot modify an ended sponsored campaign.");
        }

        var targetInfo = await catalog.GetSponsorableProjectInfoAsync(campaign.TargetId, ct);
        if (targetInfo is null || !targetInfo.IsDeveloperApproved || !targetInfo.IsPublished || !targetInfo.IsPublicOrSummaryOnly)
        {
            return MarketplaceErrors.CampaignTargetIneligible;
        }

        if (request.PinnedPostId.HasValue && !await catalog.IsPublishedPublicPostAsync(request.PinnedPostId.Value, ct))
        {
            return MarketplaceErrors.PinnedPostIneligible;
        }

        var prevSnapshot = new
        {
            campaign.PinnedPostId,
            campaign.TargetCommunityId,
            campaign.BadgeLabelEn,
            campaign.BadgeLabelAr,
            campaign.StartsAtUtc,
            campaign.EndsAtUtc
        };

        var pinChanged = campaign.PinnedPostId != request.PinnedPostId || campaign.TargetCommunityId != request.TargetCommunityId;
        if (pinChanged)
        {
            await UnpinCampaignPostAsync(campaign, ct);
        }

        campaign.UpdateDetails(
            request.PinnedPostId,
            request.TargetCommunityId,
            request.BadgeLabelEn,
            request.BadgeLabelAr,
            request.StartsAtUtc,
            request.EndsAtUtc);

        if (campaign.Status == SponsoredCampaignStatus.Active && campaign.PinnedPostId.HasValue && campaign.TargetCommunityId.HasValue)
        {
            await UpsertPinnedPostAsync(campaign.TargetCommunityId.Value, campaign.PinnedPostId.Value, campaign.DeveloperTenantId, campaign.EndsAtUtc, ct);
        }

        db.AddAuditEntry(clock, new AuditEntry(
            "SponsoredCampaign.Updated",
            nameof(SponsoredCampaign),
            campaign.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(prevSnapshot),
            NewValuesJson: AuditJson.Serialize(new
            {
                campaign.PinnedPostId,
                campaign.TargetCommunityId,
                campaign.BadgeLabelEn,
                campaign.BadgeLabelAr,
                campaign.StartsAtUtc,
                campaign.EndsAtUtc
            })));

        await db.SaveChangesAsync(ct);

        return await BuildCampaignAdminDtoAsync(campaign, targetInfo.Name, ct);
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
                var targetInfo = await catalog.GetSponsorableProjectInfoAsync(campaign.TargetId, ct);
                if (targetInfo is null || !targetInfo.IsDeveloperApproved || !targetInfo.IsPublished || !targetInfo.IsPublicOrSummaryOnly)
                {
                    return MarketplaceErrors.CampaignTargetIneligible;
                }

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
        var info = await catalog.GetSponsorableProjectInfoAsync(campaign.TargetId, ct);
        return await BuildCampaignAdminDtoAsync(campaign, info?.Name, ct);
    }

    public async Task<Result<SponsoredCampaignAnalyticsDto>> GetAnalyticsAsync(Guid campaignId, CancellationToken ct = default)
    {
        var campaign = await db.SponsoredCampaigns.AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == campaignId, ct);
        if (campaign is null)
        {
            return MarketplaceErrors.CampaignNotFound;
        }

        var dailyRows = await db.SponsoredCampaignDailyStats.AsNoTracking()
            .Where(s => s.CampaignId == campaignId)
            .OrderBy(s => s.StatDateUtc)
            .Select(s => new { s.StatDateUtc, s.Impressions, s.Clicks })
            .ToListAsync(ct);

        var dailyPoints = dailyRows
            .Select(r => new SponsoredCampaignDailyPoint(r.StatDateUtc, r.Impressions, r.Clicks, ComputeCtr(r.Impressions, r.Clicks)))
            .ToList();

        var totalImpressions = dailyRows.Sum(r => r.Impressions);
        var totalClicks = dailyRows.Sum(r => r.Clicks);
        var devName = await companies.GetNameAsync(campaign.DeveloperTenantId, ct);
        var projInfo = await catalog.GetSponsorableProjectInfoAsync(campaign.TargetId, ct);

        var summary = new SponsoredCampaignAdminDto(
            campaign.Id, campaign.DeveloperTenantId, campaign.TargetType, campaign.TargetId, campaign.PinnedPostId,
            campaign.TargetCommunityId, campaign.BadgeLabelEn, campaign.BadgeLabelAr, campaign.StartsAtUtc,
            campaign.EndsAtUtc, campaign.Status, totalImpressions, totalClicks, campaign.CreatedAtUtc,
            devName, projInfo?.Name, ComputeCtr(totalImpressions, totalClicks), campaign.IncludedPushes, campaign.IncludesPinnedPost);

        return new SponsoredCampaignAnalyticsDto(summary, dailyPoints);
    }

    public async Task<Result<(string FileName, string CsvContent)>> ExportAnalyticsCsvAsync(Guid campaignId, CancellationToken ct = default)
    {
        var analyticsResult = await GetAnalyticsAsync(campaignId, ct);
        if (analyticsResult.IsFailure)
        {
            return analyticsResult.Error;
        }

        var data = analyticsResult.Value;
        var sb = new StringBuilder();
        sb.AppendLine("CampaignId,Developer,Project,Status,DateUtc,Impressions,Clicks,CTRPercent");

        if (data.DailySeries.Count == 0)
        {
            sb.AppendLine(string.Join(',',
                EscapeCsv(data.Campaign.Id.ToString("D")),
                EscapeCsv(data.Campaign.DeveloperName ?? string.Empty),
                EscapeCsv(data.Campaign.ProjectName ?? string.Empty),
                EscapeCsv(data.Campaign.Status.ToString()),
                EscapeCsv(DateOnly.FromDateTime(clock.UtcNow).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)),
                "0",
                "0",
                "0.00"));
        }
        else
        {
            foreach (var point in data.DailySeries)
            {
                sb.AppendLine(string.Join(',',
                    EscapeCsv(data.Campaign.Id.ToString("D")),
                    EscapeCsv(data.Campaign.DeveloperName ?? string.Empty),
                    EscapeCsv(data.Campaign.ProjectName ?? string.Empty),
                    EscapeCsv(data.Campaign.Status.ToString()),
                    EscapeCsv(point.DateUtc.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)),
                    point.Impressions.ToString(CultureInfo.InvariantCulture),
                    point.Clicks.ToString(CultureInfo.InvariantCulture),
                    point.CtrPercent.ToString("F2", CultureInfo.InvariantCulture)));
            }
        }

        db.AddAuditEntry(clock, new AuditEntry(
            "SponsoredCampaign.AnalyticsExported",
            nameof(SponsoredCampaign),
            campaignId.ToString(),
            NewValuesJson: AuditJson.Serialize(new
            {
                data.Campaign.TotalImpressions,
                data.Campaign.TotalClicks,
                data.Campaign.CtrPercent
            })));
        await db.SaveChangesAsync(ct);

        var fileName = $"launch-boost-{campaignId:N}.csv";
        return (fileName, sb.ToString());
    }

    private async Task<SponsoredCampaignAdminDto> BuildCampaignAdminDtoAsync(
        SponsoredCampaign campaign,
        string? projectName,
        CancellationToken ct)
    {
        var totals = await db.SponsoredCampaignDailyStats.AsNoTracking()
            .Where(s => s.CampaignId == campaign.Id)
            .GroupBy(s => s.CampaignId)
            .Select(g => new { Impressions = g.Sum(x => x.Impressions), Clicks = g.Sum(x => x.Clicks) })
            .FirstOrDefaultAsync(ct);

        var impressions = totals?.Impressions ?? 0;
        var clicks = totals?.Clicks ?? 0;
        var devName = await companies.GetNameAsync(campaign.DeveloperTenantId, ct);

        return new SponsoredCampaignAdminDto(
            campaign.Id, campaign.DeveloperTenantId, campaign.TargetType, campaign.TargetId, campaign.PinnedPostId,
            campaign.TargetCommunityId, campaign.BadgeLabelEn, campaign.BadgeLabelAr, campaign.StartsAtUtc,
            campaign.EndsAtUtc, campaign.Status, impressions, clicks, campaign.CreatedAtUtc,
            devName, projectName, ComputeCtr(impressions, clicks), campaign.IncludedPushes, campaign.IncludesPinnedPost);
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

    internal static decimal ComputeCtr(long impressions, long clicks)
        => impressions <= 0 ? 0m : Math.Round((decimal)clicks * 100m / impressions, 2, MidpointRounding.AwayFromZero);

    private static string EscapeCsv(string value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return string.Empty;
        }

        var sanitized = value;
        if (sanitized[0] is '=' or '+' or '-' or '@' or '\t' or '\r')
        {
            sanitized = "'" + sanitized;
        }

        return sanitized.Contains(',') || sanitized.Contains('"') || sanitized.Contains('\n') || sanitized.Contains('\r')
            ? $"\"{sanitized.Replace("\"", "\"\"", StringComparison.Ordinal)}\""
            : sanitized;
    }
}

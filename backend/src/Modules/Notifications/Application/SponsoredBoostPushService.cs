using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Logging;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Modules.Notifications.Domain;
using Platform.Modules.Notifications.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Modules.Notifications.Application;

public interface ISponsoredBoostPushService
{
    Task<Result<SponsoredBoostDispatchResult>> DispatchLaunchBoostAsync(
        Guid campaignId,
        DispatchSponsoredBoostRequest request,
        CancellationToken ct = default);

    Task<SponsoredPushQuotaDto> GetDailyQuotaAsync(CancellationToken ct = default);

    Task<Result<SponsoredPushQuotaDto>> UpdateDailyLimitAsync(
        UpdateAntiSpamLimitRequest request,
        CancellationToken ct = default);
}

/// <summary>
/// Reuses INotificationDispatchEngine (ZERO separate notification system!) to send SponsoredLaunchBoost
/// alerts while enforcing the atomic SQL Server Anti-Spam Daily Limit (default 1 push/day platform-wide).
/// Serializes concurrent admin clicks with SQL Server sp_getapplock + UNIQUE (DispatchDateUtc, SequenceNumber).
/// </summary>
public sealed class SponsoredBoostPushService(
    NotificationsDbContext db,
    PlatformDbContext platformDb,
    IMarketplaceBoostReader marketplaceReader,
    INotificationAudienceDirectory audienceDirectory,
    INotificationDispatchEngine dispatchEngine,
    ITenantContext tenantContext,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock,
    ILogger<SponsoredBoostPushService> logger) : ISponsoredBoostPushService
{
    private const int DefaultDailyLimit = 1;
    private static readonly SemaphoreSlim InProcessSqliteGate = new(1, 1);

    public async Task<Result<SponsoredBoostDispatchResult>> DispatchLaunchBoostAsync(
        Guid campaignId,
        DispatchSponsoredBoostRequest request,
        CancellationToken ct = default)
    {
        if (tenantContext.ActorType != ActorType.PlatformAdmin || tenantContext.UserId is not { } adminUserId)
        {
            return Error.Forbidden("PLATFORM_ADMIN_ONLY", "Only Platform Administrators can dispatch Launch Boost pushes.");
        }

        var campaign = await marketplaceReader.GetCampaignBoostContextAsync(campaignId, ct);
        if (campaign is null)
        {
            return Error.NotFound("CAMPAIGN_NOT_FOUND", "Sponsored campaign not found.");
        }

        var now = clock.UtcNow;
        if (!campaign.IsActive || campaign.StartsAtUtc > now || campaign.EndsAtUtc <= now)
        {
            return Error.Conflict("CAMPAIGN_NOT_ACTIVE", "Launch Boost push can only be sent for an active running campaign.");
        }

        var targetCommunityId = request.TargetCommunityId ?? campaign.TargetCommunityId;
        var todayUtc = DateOnly.FromDateTime(now);
        var dailyLimit = await GetConfiguredDailyLimitAsync(ct);

        // Compute target audience before holding the atomic quota lock
        var recipients = await ResolveTargetAudienceAsync(targetCommunityId, ct);

        SponsoredPushDispatchLog logEntry;
        int usedAfter;

        if (db.Database.IsSqlServer())
        {
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var lockResult = await AcquireDailyAppLockAsync(todayUtc, ct);
            if (lockResult < 0)
            {
                return Error.Conflict("SPONSORED_PUSH_BUSY", "Another launch boost dispatch is in progress. Please retry.");
            }

            var usedToday = await db.SponsoredPushDispatchLogs.CountAsync(l => l.DispatchDateUtc == todayUtc, ct);
            if (usedToday >= dailyLimit)
            {
                return Error.Conflict(
                    "SPONSORED_PUSH_DAILY_LIMIT_REACHED",
                    $"Anti-Spam daily limit reached ({usedToday}/{dailyLimit} Sponsored Launch Boost push sent today).");
            }

            usedAfter = usedToday + 1;
            logEntry = SponsoredPushDispatchLog.Create(
                todayUtc, usedAfter, campaign.CampaignId, campaign.ProjectId, targetCommunityId,
                adminUserId, recipients.Count, now);
            db.SponsoredPushDispatchLogs.Add(logEntry);
            db.AddAuditEntry(clock, new AuditEntry(
                "SPONSORED_LAUNCH_BOOST_DISPATCHED",
                nameof(SponsoredPushDispatchLog),
                logEntry.Id.ToString(),
                NewValuesJson: AuditJson.Serialize(new
                {
                    campaign.CampaignId,
                    campaign.ProjectId,
                    targetCommunityId,
                    recipientsCount = recipients.Count,
                    dailyUsed = usedAfter,
                    dailyLimit
                })));

            try
            {
                await db.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
            }
            catch (DbUpdateException)
            {
                return Error.Conflict(
                    "SPONSORED_PUSH_DAILY_LIMIT_REACHED",
                    $"Anti-Spam daily limit reached ({dailyLimit}/{dailyLimit} Sponsored Launch Boost push sent today).");
            }
        }
        else
        {
            await InProcessSqliteGate.WaitAsync(ct);
            try
            {
                var usedToday = await db.SponsoredPushDispatchLogs.CountAsync(l => l.DispatchDateUtc == todayUtc, ct);
                if (usedToday >= dailyLimit)
                {
                    return Error.Conflict(
                        "SPONSORED_PUSH_DAILY_LIMIT_REACHED",
                        $"Anti-Spam daily limit reached ({usedToday}/{dailyLimit} Sponsored Launch Boost push sent today).");
                }

                usedAfter = usedToday + 1;
                logEntry = SponsoredPushDispatchLog.Create(
                    todayUtc, usedAfter, campaign.CampaignId, campaign.ProjectId, targetCommunityId,
                    adminUserId, recipients.Count, now);
                db.SponsoredPushDispatchLogs.Add(logEntry);
                db.AddAuditEntry(clock, new AuditEntry(
                    "SPONSORED_LAUNCH_BOOST_DISPATCHED",
                    nameof(SponsoredPushDispatchLog),
                    logEntry.Id.ToString(),
                    NewValuesJson: AuditJson.Serialize(new
                    {
                        campaign.CampaignId,
                        campaign.ProjectId,
                        targetCommunityId,
                        recipientsCount = recipients.Count,
                        dailyUsed = usedAfter,
                        dailyLimit
                    })));
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                return Error.Conflict(
                    "SPONSORED_PUSH_DAILY_LIMIT_REACHED",
                    $"Anti-Spam daily limit reached ({dailyLimit}/{dailyLimit} Sponsored Launch Boost push sent today).");
            }
            finally
            {
                InProcessSqliteGate.Release();
            }
        }

        // Reuse THE SAME unified notification engine (In-App + SignalR + Mobile Push + Deep Link)
        var titleEn = string.IsNullOrWhiteSpace(request.CustomHeadlineEn)
            ? $"{campaign.BadgeLabelEn}: {campaign.ProjectName}"
            : request.CustomHeadlineEn.Trim();
        var titleAr = string.IsNullOrWhiteSpace(request.CustomHeadlineAr)
            ? $"{campaign.BadgeLabelAr}: {campaign.ProjectName}"
            : request.CustomHeadlineAr.Trim();

        var communityNoteEn = !string.IsNullOrWhiteSpace(campaign.TargetCommunityNameEn)
            ? $" in {campaign.TargetCommunityNameEn}"
            : string.Empty;
        var communityNoteAr = !string.IsNullOrWhiteSpace(campaign.TargetCommunityNameAr)
            ? $" في مجتمع {campaign.TargetCommunityNameAr}"
            : string.Empty;

        var draft = new NotificationDraft(
            NotificationType.SponsoredLaunchBoost,
            NotificationPriority.High,
            TitleEn: titleEn,
            TitleAr: titleAr,
            BodyEn: $"{campaign.DeveloperName} launched {campaign.ProjectName}{communityNoteEn}. Tap to explore live availability and pricing.",
            BodyAr: $"أطلقت {campaign.DeveloperName} مشروع {campaign.ProjectName}{communityNoteAr}. اضغط لاستكشاف التوفر والأسعار الحية الآن.",
            DeepLink: $"/portal/marketplace/projects/{campaign.ProjectId}",
            EntityType: "Project",
            EntityId: campaign.ProjectId,
            SourceDeveloperTenantId: campaign.DeveloperTenantId,
            DeduplicationPrefix: $"boost:{logEntry.Id:N}");

        var dispatchResult = await dispatchEngine.DispatchAsync(draft, recipients, ct);

        logger.LogInformation(
            "Sponsored Launch Boost {LogId} dispatched for campaign {CampaignId} to {Recipients} users ({PushCount} push devices).",
            logEntry.Id, campaign.CampaignId, recipients.Count, dispatchResult.PushAttemptedCount);

        return Result<SponsoredBoostDispatchResult>.Success(new SponsoredBoostDispatchResult(
            logEntry.Id,
            campaign.CampaignId,
            campaign.ProjectId,
            targetCommunityId,
            dispatchResult.PersistedCount,
            dispatchResult.PushAttemptedCount,
            usedAfter,
            dailyLimit,
            logEntry.DispatchedAtUtc));
    }

    public async Task<SponsoredPushQuotaDto> GetDailyQuotaAsync(CancellationToken ct = default)
    {
        var todayUtc = DateOnly.FromDateTime(clock.UtcNow);
        var limit = await GetConfiguredDailyLimitAsync(ct);
        var used = await db.SponsoredPushDispatchLogs.AsNoTracking()
            .CountAsync(l => l.DispatchDateUtc == todayUtc, ct);

        var recent = await db.SponsoredPushDispatchLogs.AsNoTracking()
            .OrderByDescending(l => l.DispatchedAtUtc)
            .Take(20)
            .Select(l => new SponsoredPushDispatchLogItem(
                l.Id, l.CampaignId, l.ProjectId, l.TargetCommunityId, l.RecipientCount, l.DispatchedAtUtc))
            .ToListAsync(ct);

        return new SponsoredPushQuotaDto(todayUtc, limit, used, Math.Max(0, limit - used), recent);
    }

    public async Task<Result<SponsoredPushQuotaDto>> UpdateDailyLimitAsync(
        UpdateAntiSpamLimitRequest request,
        CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        var setting = await platformDb.PlatformSettings
            .FirstOrDefaultAsync(s => s.Key == PlatformSettingKeys.DailySponsoredPushLimit, ct);

        var previous = setting?.Value;
        if (setting is null)
        {
            platformDb.PlatformSettings.Add(PlatformSetting.Create(
                PlatformSettingKeys.DailySponsoredPushLimit,
                request.DailyLimit.ToString(),
                "Maximum Sponsored Launch Boost push notifications allowed platform-wide per UTC day (Anti-Spam).",
                now,
                tenantContext.UserId));
        }
        else
        {
            setting.UpdateValue(request.DailyLimit.ToString(), now, tenantContext.UserId);
        }

        platformDb.AddAuditEntry(clock, new AuditEntry(
            "SPONSORED_PUSH_DAILY_LIMIT_UPDATED",
            nameof(PlatformSetting),
            PlatformSettingKeys.DailySponsoredPushLimit,
            PreviousValuesJson: previous is null ? null : AuditJson.Serialize(new { dailyLimit = previous }),
            NewValuesJson: AuditJson.Serialize(new { dailyLimit = request.DailyLimit })));

        await platformDb.SaveChangesAsync(ct);
        return Result<SponsoredPushQuotaDto>.Success(await GetDailyQuotaAsync(ct));
    }

    private async Task<int> GetConfiguredDailyLimitAsync(CancellationToken ct)
    {
        var raw = await platformDb.PlatformSettings.AsNoTracking()
            .Where(s => s.Key == PlatformSettingKeys.DailySponsoredPushLimit)
            .Select(s => s.Value)
            .FirstOrDefaultAsync(ct);

        return int.TryParse(raw, out var parsed) && parsed >= 1 ? parsed : DefaultDailyLimit;
    }

    private async Task<IReadOnlyList<AudienceRecipient>> ResolveTargetAudienceAsync(Guid? targetCommunityId, CancellationToken ct)
    {
        if (!targetCommunityId.HasValue)
        {
            return await audienceDirectory.GetAllApprovedBrokerageUsersAsync(vipOnly: false, ct);
        }

        var developerIds = await marketplaceReader.GetDeveloperIdsInCommunityAsync(targetCommunityId.Value, ct);
        if (developerIds.Count == 0)
        {
            return [];
        }

        List<(Guid UserId, Guid TenantId)> followers;
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            followers = await db.DeveloperFollows.AsNoTracking().IgnoreQueryFilters()
                .Where(f => developerIds.Contains(f.DeveloperTenantId))
                .Select(f => new ValueTuple<Guid, Guid>(f.UserId, f.TenantId))
                .ToListAsync(ct);
        }

        if (followers.Count == 0)
        {
            return [];
        }

        var tenantIds = followers.Select(f => f.TenantId).Distinct().ToArray();
        var activeUsers = await audienceDirectory.GetActiveUsersByCompaniesAsync(tenantIds, ct);
        var followerUserIds = followers.Select(f => f.UserId).ToHashSet();
        return activeUsers.Where(u => followerUserIds.Contains(u.UserId)).ToList();
    }

    private async Task<int> AcquireDailyAppLockAsync(DateOnly dateUtc, CancellationToken ct)
    {
        var connection = db.Database.GetDbConnection();
        if (connection.State != ConnectionState.Open)
        {
            await connection.OpenAsync(ct);
        }

        await using var cmd = connection.CreateCommand();
        cmd.Transaction = db.Database.CurrentTransaction?.GetDbTransaction();
        cmd.CommandText = "EXEC @res = sp_getapplock @Resource = @resource, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 5000;";
        cmd.Parameters.Add(new SqlParameter("@resource", SqlDbType.NVarChar, 128)
        {
            Value = $"ntf:sponsored-push:{dateUtc:yyyy-MM-dd}"
        });
        var resultParam = new SqlParameter("@res", SqlDbType.Int) { Direction = ParameterDirection.Output };
        cmd.Parameters.Add(resultParam);
        await cmd.ExecuteNonQueryAsync(ct);
        return Convert.ToInt32(resultParam.Value);
    }
}

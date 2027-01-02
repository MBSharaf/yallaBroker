using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Modules.Notifications.Domain;
using Platform.Modules.Notifications.Persistence;
using Platform.Modules.Notifications.Push;
using Platform.Modules.Notifications.Realtime;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

public sealed record NotificationDraft(
    NotificationType Type,
    NotificationPriority Priority,
    string TitleEn,
    string TitleAr,
    string BodyEn,
    string BodyAr,
    string DeepLink,
    string? EntityType,
    Guid? EntityId,
    Guid? SourceDeveloperTenantId,
    string? DeduplicationPrefix);

public sealed record NotificationDispatchResult(int PersistedCount, int PushAttemptedCount);

/// <summary>
/// THE SINGLE UNIFIED NOTIFICATION DELIVERY ENGINE reused across Catalog updates, Dual VIP alerts,
/// SponsoredLaunchBoost campaigns, Company approvals, and future Chat / Leads / Deals events.
/// Performs batched zero-N+1 preference & push token lookups, persists in-app notifications,
/// pushes live SignalR updates, and dispatches native mobile pushes via IPushNotificationSender.
/// </summary>
public interface INotificationDispatchEngine
{
    Task<NotificationDispatchResult> DispatchAsync(
        NotificationDraft draft,
        IReadOnlyList<AudienceRecipient> recipients,
        CancellationToken ct = default);
}

public sealed class NotificationDispatchEngine(
    NotificationsDbContext db,
    TenantContext mutableTenantContext,
    IRealtimeNotificationPusher realtime,
    IPushNotificationSender pushSender,
    IPushTokenCleaner tokenCleaner,
    IDateTimeProvider clock,
    ILogger<NotificationDispatchEngine> logger) : INotificationDispatchEngine
{
    /// <summary>A phone takes the order of a text from its first letter, so an Arabic one that begins with an English name needs this unseen mark.</summary>
    private const char RightToLeft = '\u200F';

    /// <summary>A notification for everyone goes out in parts of this size, so its memory and its transactions stay small.</summary>
    private const int ChunkSize = 1_000;

    public async Task<NotificationDispatchResult> DispatchAsync(
        NotificationDraft draft,
        IReadOnlyList<AudienceRecipient> recipients,
        CancellationToken ct = default)
    {
        var uniqueRecipients = recipients
            .GroupBy(r => r.UserId)
            .Select(g => g.First())
            .ToList();

        if (uniqueRecipients.Count == 0)
        {
            return new NotificationDispatchResult(0, 0);
        }

        var persisted = 0;
        var pushed = 0;
        foreach (var chunk in uniqueRecipients.Chunk(ChunkSize))
        {
            // When a part fails, the sender tries again later: people of the parts before it are skipped by the deduplication key.
            var (chunkPersisted, chunkPushed) = await DispatchChunkAsync(draft, chunk, ct);
            persisted += chunkPersisted;
            pushed += chunkPushed;
            if (uniqueRecipients.Count > ChunkSize)
            {
                db.ChangeTracker.Clear();
            }
        }

        return new NotificationDispatchResult(persisted, pushed);
    }

    private async Task<NotificationDispatchResult> DispatchChunkAsync(
        NotificationDraft draft,
        IReadOnlyList<AudienceRecipient> uniqueRecipients,
        CancellationToken ct)
    {
        var userIds = uniqueRecipients.Select(r => r.UserId).ToArray();
        var now = clock.UtcNow;

        Dictionary<Guid, (bool InApp, bool Push)> prefsByUser;
        HashSet<Guid> alreadyNotifiedUsers;
        Dictionary<Guid, List<(string Token, PushPlatform Platform, bool IsArabic)>> tokensByUser;
        Dictionary<Guid, int> unreadBeforeByUser;

        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            prefsByUser = await db.UserNotificationPreferences.AsNoTracking().IgnoreQueryFilters()
                .Where(p => userIds.Contains(p.UserId) && p.NotificationType == draft.Type)
                .Select(p => new { p.UserId, p.InAppEnabled, p.PushEnabled })
                .ToDictionaryAsync(p => p.UserId, p => (p.InAppEnabled, p.PushEnabled), ct);

            alreadyNotifiedUsers = [];
            if (!string.IsNullOrWhiteSpace(draft.DeduplicationPrefix))
            {
                var dedupKey = draft.DeduplicationPrefix.Trim();
                var existing = await db.Notifications.AsNoTracking().IgnoreQueryFilters()
                    .Where(n => userIds.Contains(n.RecipientUserId) && n.DeduplicationKey == dedupKey)
                    .Select(n => n.RecipientUserId)
                    .ToListAsync(ct);
                alreadyNotifiedUsers = existing.ToHashSet();
            }

            var lastSeenAfter = now - PushDeviceToken.QuietLimit;
            var rawTokens = await db.PushDeviceTokens.AsNoTracking().IgnoreQueryFilters()
                .Where(t => userIds.Contains(t.UserId) && t.IsActive && t.LastSeenAtUtc > lastSeenAfter)
                .Select(t => new { t.UserId, t.Token, t.Platform, t.Language })
                .ToListAsync(ct);

            tokensByUser = rawTokens
                .GroupBy(t => t.UserId)
                .ToDictionary(g => g.Key, g => g.Select(x => (x.Token, x.Platform, x.Language == "ar")).ToList());

            unreadBeforeByUser = await db.Notifications.AsNoTracking().IgnoreQueryFilters()
                .Where(n => userIds.Contains(n.RecipientUserId) && !n.IsRead)
                .GroupBy(n => n.RecipientUserId)
                .Select(g => new { UserId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.UserId, x => x.Count, ct);

            var created = new List<Notification>(uniqueRecipients.Count);
            var pushPayloads = new List<PushPayload>();

            foreach (var recipient in uniqueRecipients)
            {
                if (alreadyNotifiedUsers.Contains(recipient.UserId))
                {
                    continue;
                }

                var (inAppEnabled, pushEnabled) = prefsByUser.TryGetValue(recipient.UserId, out var pref)
                    ? pref
                    : (true, true);

                Notification? entity = null;
                if (inAppEnabled)
                {
                    entity = Notification.Create(
                        recipient.TenantId,
                        recipient.UserId,
                        draft.Type,
                        draft.Priority,
                        draft.TitleEn,
                        draft.TitleAr,
                        draft.BodyEn,
                        draft.BodyAr,
                        draft.DeepLink,
                        draft.EntityType,
                        draft.EntityId,
                        draft.SourceDeveloperTenantId,
                        now,
                        draft.DeduplicationPrefix);
                    db.Notifications.Add(entity);
                    created.Add(entity);
                }

                if (pushEnabled && tokensByUser.TryGetValue(recipient.UserId, out var devices))
                {
                    var notificationId = entity?.Id ?? Guid.CreateVersion7();
                    foreach (var (token, platform, isArabic) in devices)
                    {
                        pushPayloads.Add(new PushPayload(
                            token,
                            platform,
                            isArabic ? RightToLeft + draft.TitleAr : draft.TitleEn,
                            isArabic ? RightToLeft + draft.BodyAr : draft.BodyEn,
                            draft.DeepLink,
                            draft.Type,
                            draft.Priority,
                            notificationId));
                    }
                }
            }

            if (created.Count > 0)
            {
                await db.SaveChangesAsync(ct);
            }

            // Deliver realtime SignalR notifications to online users
            await Task.WhenAll(created.Select(async n =>
            {
                var dto = new NotificationDto(
                    n.Id, n.Type, n.Priority, n.TitleEn, n.TitleAr, n.BodyEn, n.BodyAr,
                    n.DeepLink, n.EntityType, n.EntityId, n.SourceDeveloperTenantId,
                    n.IsRead, n.ReadAtUtc, n.CreatedAtUtc);
                var unreadCount = unreadBeforeByUser.GetValueOrDefault(n.RecipientUserId, 0) + 1;
                try
                {
                    await realtime.PushNotificationAsync(n.RecipientUserId, dto, unreadCount, ct);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    logger.LogWarning(ex, "SignalR realtime push failed for user {UserId}", n.RecipientUserId);
                }
            }));

            // Deliver mobile push batch and revoke stale Expo/FCM/APNs tokens
            var pushSummary = await pushSender.SendBatchAsync(pushPayloads, ct);
            await tokenCleaner.RemoveAsync(pushSummary.InvalidTokens, now, ct);

            return new NotificationDispatchResult(created.Count, pushSummary.AttemptedCount);
        }
    }
}

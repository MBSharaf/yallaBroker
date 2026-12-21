using Microsoft.EntityFrameworkCore;
using Platform.Modules.Notifications.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

public sealed class NotificationsBrokerageReader(
    NotificationsDbContext db,
    INotificationFollowService followService,
    INotificationInboxService inboxService,
    TenantContext mutableTenantContext) : INotificationsBrokerageReader
{
    public async Task<Dictionary<Guid, int>> GetFollowCountsByUsersAsync(
        Guid tenantId,
        IReadOnlyCollection<Guid> userIds,
        CancellationToken ct = default)
    {
        if (userIds.Count == 0)
        {
            return [];
        }

        var distinct = userIds.Distinct().ToArray();
        // DeveloperFollows RLS isolates per individual UserId; supervisor team summaries read
        // strictly tenant-scoped aggregate counts for authorized team userIds only.
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        return await db.DeveloperFollows.AsNoTracking().IgnoreQueryFilters()
            .Where(f => f.TenantId == tenantId && distinct.Contains(f.UserId))
            .GroupBy(f => f.UserId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count, ct);
    }

    public async Task<BrokeragePersonalNotificationsSnapshot> GetPersonalSnapshotAsync(
        int maxFollows,
        int maxNotifications,
        CancellationToken ct = default)
    {
        var allFollows = await followService.ListFollowedAsync(ct);
        var inbox = await inboxService.ListAsync(unreadOnly: false, type: null, page: 1, pageSize: Math.Clamp(maxNotifications, 1, 20), ct);

        var follows = allFollows
            .Take(Math.Clamp(maxFollows, 1, 50))
            .Select(f => new BrokerageFollowedDevItem(f.DeveloperId, f.DeveloperName, f.CountryCode, f.FollowedAtUtc))
            .ToList();

        var previews = inbox.Items
            .Select(n => new BrokerageNotificationPreview(
                n.Id, (byte)n.Type, (byte)n.Priority, n.TitleEn, n.TitleAr, n.BodyEn, n.BodyAr,
                n.DeepLink, n.IsRead, n.CreatedAtUtc))
            .ToList();

        return new BrokeragePersonalNotificationsSnapshot(follows, allFollows.Count, inbox.UnreadCount, previews);
    }
}

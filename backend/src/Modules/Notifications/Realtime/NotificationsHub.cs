using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Platform.Modules.Notifications.Application;

namespace Platform.Modules.Notifications.Realtime;

/// <summary>
/// Authenticated SignalR Hub delivering live notifications and unread counter updates
/// to both Web (HttpOnly cookie) and Mobile (Bearer JWT) clients.
/// User identity comes strictly from the verified JWT/Cookie principal — never client-supplied IDs.
/// </summary>
[Authorize]
public sealed class NotificationsHub : Hub
{
    public const string Route = "/hubs/notifications";
    public const string EventNotificationReceived = "NotificationReceived";
    public const string EventUnreadCountChanged = "UnreadCountChanged";

    public static string UserGroup(Guid userId) => $"user:{userId:D}";

    public override async Task OnConnectedAsync()
    {
        if (TryGetUserId(Context.User, out var userId))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, UserGroup(userId));
        }
        else
        {
            Context.Abort();
            return;
        }

        await base.OnConnectedAsync();
    }

    private static bool TryGetUserId(ClaimsPrincipal? principal, out Guid userId)
    {
        var raw = principal?.FindFirstValue("sub") ?? principal?.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(raw, out userId);
    }
}

public interface IRealtimeNotificationPusher
{
    Task PushNotificationAsync(Guid userId, NotificationDto notification, int unreadCount, CancellationToken ct = default);
    Task PushUnreadCountAsync(Guid userId, int unreadCount, CancellationToken ct = default);
}

public sealed class SignalRNotificationPusher(IHubContext<NotificationsHub> hubContext) : IRealtimeNotificationPusher
{
    public async Task PushNotificationAsync(Guid userId, NotificationDto notification, int unreadCount, CancellationToken ct = default)
    {
        var group = hubContext.Clients.Group(NotificationsHub.UserGroup(userId));
        await group.SendAsync(NotificationsHub.EventNotificationReceived, notification, ct);
        await group.SendAsync(NotificationsHub.EventUnreadCountChanged, unreadCount, ct);
    }

    public Task PushUnreadCountAsync(Guid userId, int unreadCount, CancellationToken ct = default)
        => hubContext.Clients.Group(NotificationsHub.UserGroup(userId))
            .SendAsync(NotificationsHub.EventUnreadCountChanged, unreadCount, ct);
}

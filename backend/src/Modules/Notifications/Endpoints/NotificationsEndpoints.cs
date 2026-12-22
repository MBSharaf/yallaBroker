using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Infrastructure.Http;
using Platform.Modules.Notifications.Application;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Security;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Notifications.Endpoints;

public static class NotificationsEndpoints
{
    public static RouteGroupBuilder MapNotificationsModuleEndpoints(this RouteGroupBuilder v1)
    {
        // 1. Notifications Inbox, Preferences & Push Device Registration (All authenticated users)
        var ntf = v1.MapGroup("/notifications")
            .WithTags("Notifications")
            .RequireAuthorization();

        ntf.MapGet("/", async (
            bool? unreadOnly,
            NotificationType? type,
            int? page,
            int? pageSize,
            INotificationInboxService svc,
            CancellationToken ct)
            => Results.Ok(await svc.ListAsync(unreadOnly ?? false, type, page ?? 1, pageSize ?? 20, ct)));

        ntf.MapGet("/unread-count", async (INotificationInboxService svc, CancellationToken ct)
            => Results.Ok(await svc.GetUnreadCountAsync(ct)));

        ntf.MapPost("/{id:guid}/read", async (Guid id, INotificationInboxService svc, HttpContext http, CancellationToken ct)
            => (await svc.MarkReadAsync(id, ct)).ToHttpResult(http));

        ntf.MapPost("/read-all", async (INotificationInboxService svc, CancellationToken ct)
            => Results.Ok(new { markedRead = await svc.MarkAllReadAsync(ct) }));

        ntf.MapGet("/preferences", async (INotificationInboxService svc, CancellationToken ct)
            => Results.Ok(await svc.GetPreferencesAsync(ct)));

        ntf.MapPut("/preferences", async (
            UpdateNotificationPreferencesRequest request,
            INotificationInboxService svc,
            HttpContext http,
            CancellationToken ct)
            => (await svc.UpdatePreferencesAsync(request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdateNotificationPreferencesRequest>();

        ntf.MapPost("/devices", async (
            RegisterPushDeviceRequest request,
            INotificationInboxService svc,
            HttpContext http,
            CancellationToken ct)
            => (await svc.RegisterDeviceAsync(request, ct)).ToHttpResult(http))
            .ValidateRequest<RegisterPushDeviceRequest>();

        ntf.MapDelete("/devices", async (
            string? token,
            string? deviceId,
            INotificationInboxService svc,
            HttpContext http,
            CancellationToken ct)
            => (await svc.UnregisterDeviceAsync(new UnregisterPushDeviceRequest(token, deviceId), ct)).ToHttpResult(http));

        // 2. Following System (Brokerage employees with marketplace.follow.manage)
        var follows = v1.MapGroup("/marketplace/follows")
            .WithTags("Following")
            .RequireAuthorization("BrokerageOnly");

        follows.MapGet("/", async (INotificationFollowService svc, CancellationToken ct)
            => Results.Ok(await svc.ListFollowedAsync(ct)))
            .RequireAuthorization(P.PolicyNameFor(P.Marketplace.View));

        follows.MapGet("/status", async (string? developerIds, INotificationFollowService svc, CancellationToken ct) =>
        {
            var parsed = string.IsNullOrWhiteSpace(developerIds)
                ? []
                : developerIds.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .Select(s => Guid.TryParse(s, out var g) ? g : Guid.Empty)
                    .Where(g => g != Guid.Empty)
                    .ToArray();
            return Results.Ok(await svc.GetFollowStatusAsync(parsed, ct));
        }).RequireAuthorization(P.PolicyNameFor(P.Marketplace.View));

        follows.MapPost("/{developerId:guid}", async (
            Guid developerId,
            INotificationFollowService svc,
            HttpContext http,
            CancellationToken ct)
            => (await svc.FollowAsync(developerId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Marketplace.FollowManage));

        follows.MapDelete("/{developerId:guid}", async (
            Guid developerId,
            INotificationFollowService svc,
            HttpContext http,
            CancellationToken ct)
            => (await svc.UnfollowAsync(developerId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Marketplace.FollowManage));

        v1.MapGet("/developer/reach", async (INotificationFollowService svc, CancellationToken ct)
            => Results.Ok(await svc.GetMyReachAsync(ct)))
            .WithTags("Developer Workspace")
            .RequireAuthorization(P.PolicyNameFor(P.Projects.View));

        // 3. Platform Admin: Sponsored Launch Boost Push + Anti-Spam Daily Limit
        var adminCampaigns = v1.MapGroup("/admin/sponsored-campaigns")
            .WithTags("Platform Admin - Launch Boost")
            .RequireAuthorization("PlatformAdminOnly");

        adminCampaigns.MapGet("/push-quota", async (ISponsoredBoostPushService svc, CancellationToken ct)
            => Results.Ok(await svc.GetDailyQuotaAsync(ct)))
            .RequireAuthorization(P.PolicyNameFor(P.PlatformAdmin.CampaignsView));

        adminCampaigns.MapPost("/{id:guid}/push-boost", async (
            Guid id,
            DispatchSponsoredBoostRequest? request,
            ISponsoredBoostPushService svc,
            HttpContext http,
            CancellationToken ct)
            => (await svc.DispatchLaunchBoostAsync(id, request ?? new DispatchSponsoredBoostRequest(), ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.PlatformAdmin.CampaignsActivateStop));

        adminCampaigns.MapPut("/anti-spam-limit", async (
            UpdateAntiSpamLimitRequest request,
            ISponsoredBoostPushService svc,
            HttpContext http,
            CancellationToken ct)
            => (await svc.UpdateDailyLimitAsync(request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdateAntiSpamLimitRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.PlatformAdmin.CampaignsAntiSpamManage));

        return v1;
    }
}

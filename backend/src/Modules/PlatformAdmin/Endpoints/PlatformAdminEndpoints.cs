using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Infrastructure.Http;
using Platform.Modules.PlatformAdmin.Application;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Shared.Contracts;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.PlatformAdmin.Endpoints;

internal static class PlatformAdminEndpoints
{
    public static RouteGroupBuilder MapPlatformAdminModuleEndpoints(this RouteGroupBuilder v1)
    {
        // Active announcements visible to any authenticated user (Developers & Brokerages see audience-matched announcements)
        v1.MapGet("/announcements/active", async (IPlatformContentModerationService svc, CancellationToken ct)
            => Results.Ok(await svc.ListActiveAnnouncementsForViewerAsync(ct)))
            .RequireAuthorization()
            .WithTags("Platform Announcements")
            .WithName("GetActivePlatformAnnouncements");

        // The contact page: open to everyone, so it has the tight per-address limit.
        v1.MapPost("/public/contact", async (SendContactMessageRequest request, IContactMessageService svc, CancellationToken ct)
            => Results.Accepted(value: await svc.ReceiveAsync(request, ct)))
            .ValidateRequest<SendContactMessageRequest>()
            .AllowAnonymous()
            .RequireRateLimiting(RateLimitPolicies.Credentials)
            .WithTags("Public")
            .WithName("SendContactMessage");

        var tickets = v1.MapGroup("/support/tickets")
            .RequireAuthorization("ApprovedCompanyOnly")
            .WithTags("Support");
        tickets.MapGet("/", async (ISupportTicketService svc, HttpContext http, CancellationToken ct)
            => (await svc.ListMineAsync(ct)).ToHttpResult(http));
        tickets.MapGet("/{ticketId:guid}", async (Guid ticketId, ISupportTicketService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetMineAsync(ticketId, ct)).ToHttpResult(http));
        tickets.MapPost("/", async (OpenSupportTicketRequest request, ISupportTicketService svc, HttpContext http, CancellationToken ct)
            => (await svc.OpenAsync(request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<OpenSupportTicketRequest>();
        tickets.MapPost("/{ticketId:guid}/messages", async (Guid ticketId, SendSupportMessageRequest request, ISupportTicketService svc, HttpContext http, CancellationToken ct)
            => (await svc.SendAsync(ticketId, request, ct)).ToHttpResult(http))
            .ValidateRequest<SendSupportMessageRequest>();

        var admin = v1.MapGroup("/admin")
            .RequireAuthorization("PlatformAdminOnly");

        var support = admin.MapGroup("/support/tickets").WithTags("Platform Admin — Support");
        support.MapGet("/", async (SupportTicketStatus? status, int? page, int? pageSize, ISupportQueueService svc, CancellationToken ct)
            => Results.Ok(await svc.ListAsync(status, page ?? 1, pageSize ?? 50, ct)))
            .Needs(P.PlatformAdmin.SupportManage);
        support.MapGet("/{ticketId:guid}", async (Guid ticketId, ISupportQueueService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetAsync(ticketId, ct)).ToHttpResult(http))
            .Needs(P.PlatformAdmin.SupportManage);
        support.MapPost("/{ticketId:guid}/messages", async (Guid ticketId, SendSupportMessageRequest request, ISupportQueueService svc, HttpContext http, CancellationToken ct)
            => (await svc.ReplyAsync(ticketId, request, ct)).ToHttpResult(http))
            .ValidateRequest<SendSupportMessageRequest>()
            .Needs(P.PlatformAdmin.SupportManage);
        support.MapPost("/{ticketId:guid}/solve", async (Guid ticketId, ISupportQueueService svc, HttpContext http, CancellationToken ct)
            => (await svc.SolveAsync(ticketId, ct)).ToHttpResult(http))
            .Needs(P.PlatformAdmin.SupportManage);

        var requests = admin.MapGroup("/contact-requests").WithTags("Platform Admin — Contact Requests");
        requests.MapGet("/", async (ContactRequestStatus? status, int? page, int? pageSize, IContactRequestService svc, CancellationToken ct)
            => Results.Ok(await svc.ListAsync(status, page ?? 1, pageSize ?? 50, ct)))
            .Needs(P.PlatformAdmin.SupportManage);
        requests.MapPost("/{requestId:guid}/done", async (Guid requestId, IContactRequestService svc, HttpContext http, CancellationToken ct)
            => (await svc.SetDoneAsync(requestId, done: true, ct)).ToHttpResult(http))
            .Needs(P.PlatformAdmin.SupportManage);
        requests.MapPost("/{requestId:guid}/reopen", async (Guid requestId, IContactRequestService svc, HttpContext http, CancellationToken ct)
            => (await svc.SetDoneAsync(requestId, done: false, ct)).ToHttpResult(http))
            .Needs(P.PlatformAdmin.SupportManage);

        // 1. Live Platform Analytics (Zero Mock Data)
        admin.MapGet("/analytics/overview", async (IPlatformAnalyticsService svc, CancellationToken ct)
            => Results.Ok(await svc.GetOverviewAsync(ct)))
            .Needs(P.PlatformAdmin.AnalyticsView)
            .WithTags("Platform Admin — Analytics")
            .WithName("AdminGetPlatformAnalytics");

        // 2. Content Moderation & Announcements
        var mod = admin.MapGroup("/moderation").WithTags("Platform Admin — Content Moderation");
        mod.MapGet("/posts", async (string? search, Guid? developerId, int? page, int? pageSize, IPlatformContentModerationService svc, CancellationToken ct)
            => Results.Ok(await svc.ListPublishedPostsAsync(search, developerId, page ?? 1, pageSize ?? 25, ct)))
            .Needs(P.PlatformAdmin.PostsView);
        mod.MapPost("/posts/{postId:guid}/remove", async (Guid postId, ModerateRemovePostRequest request, IPlatformContentModerationService svc, HttpContext http, CancellationToken ct)
            => (await svc.RemoveViolatingPostAsync(postId, request, ct)).ToHttpResult(http))
            .ValidateRequest<ModerateRemovePostRequest>()
            .Needs(P.PlatformAdmin.PostsModerateDelete);
        mod.MapGet("/history", async (int? page, int? pageSize, IPlatformContentModerationService svc, CancellationToken ct)
            => Results.Ok(await svc.ListModerationHistoryAsync(page ?? 1, pageSize ?? 25, ct)))
            .Needs(P.PlatformAdmin.PostsView);

        mod.MapGet("/projects", async (string? search, int? page, int? pageSize, ICatalogAdminBridge catalog, CancellationToken ct)
            => Results.Ok(await catalog.ListModeratableProjectsAsync(search, page ?? 1, pageSize ?? 25, ct)))
            .Needs(P.PlatformAdmin.PostsView);
        mod.MapPost("/projects/{projectId:guid}/hide", async (Guid projectId, ModerateRemovePostRequest request, ICatalogAdminBridge catalog, HttpContext http, CancellationToken ct)
            => (await catalog.HideProjectAsync(projectId, request.Reason, ct)).ToHttpResult(http))
            .ValidateRequest<ModerateRemovePostRequest>()
            .Needs(P.PlatformAdmin.ProjectsHide);
        mod.MapPost("/projects/{projectId:guid}/show", async (Guid projectId, ICatalogAdminBridge catalog, HttpContext http, CancellationToken ct)
            => (await catalog.ShowProjectAsync(projectId, ct)).ToHttpResult(http))
            .Needs(P.PlatformAdmin.ProjectsHide);

        var notes = admin.MapGroup("/companies/{companyId:guid}/notes").WithTags("Platform Admin — Company Notes");
        notes.MapGet("/", async (Guid companyId, ICompanyNoteService svc, CancellationToken ct) => Results.Ok(await svc.ListAsync(companyId, ct)))
            .Needs(P.PlatformAdmin.CompaniesView);
        notes.MapPost("/", async (Guid companyId, WriteCompanyNoteRequest request, ICompanyNoteService svc, HttpContext http, CancellationToken ct)
            => (await svc.WriteAsync(companyId, request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<WriteCompanyNoteRequest>()
            .Needs(P.PlatformAdmin.CompaniesView);

        var announcements = admin.MapGroup("/announcements").WithTags("Platform Admin — Announcements");
        announcements.MapGet("/", async (IPlatformContentModerationService svc, CancellationToken ct)
            => Results.Ok(await svc.ListAnnouncementsForAdminAsync(ct)))
            .Needs(P.PlatformAdmin.PostsView);
        announcements.MapPost("/", async (SavePlatformAnnouncementRequest request, IPlatformContentModerationService svc, HttpContext http, CancellationToken ct)
            => (await svc.CreateAnnouncementAsync(request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<SavePlatformAnnouncementRequest>()
            .Needs(P.PlatformAdmin.AnnouncementsManage);
        announcements.MapPut("/{id:guid}", async (Guid id, SavePlatformAnnouncementRequest request, IPlatformContentModerationService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdateAnnouncementAsync(id, request, ct)).ToHttpResult(http))
            .ValidateRequest<SavePlatformAnnouncementRequest>()
            .Needs(P.PlatformAdmin.AnnouncementsManage);
        announcements.MapDelete("/{id:guid}", async (Guid id, IPlatformContentModerationService svc, HttpContext http, CancellationToken ct)
            => (await svc.DeleteAnnouncementAsync(id, ct)).ToHttpResult(http))
            .Needs(P.PlatformAdmin.AnnouncementsManage);

        // 3. Platform Admin Staff & Custom Roles
        var staff = admin.MapGroup("/staff").WithTags("Platform Admin — Staff & Roles");
        staff.MapGet("/", async (string? search, int? page, int? pageSize, IPlatformStaffService svc, CancellationToken ct)
            => Results.Ok(await svc.ListStaffAsync(search, page ?? 1, pageSize ?? 25, ct)))
            .Needs(P.PlatformAdmin.UsersView);
        staff.MapPost("/", async (CreatePlatformAdminRequest request, IPlatformStaffService svc, HttpContext http, CancellationToken ct)
            => (await svc.CreateStaffAsync(request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<CreatePlatformAdminRequest>()
            .Needs(P.PlatformAdmin.UsersManage);
        staff.MapPatch("/{userId:guid}/role", async (Guid userId, UpdatePlatformAdminRoleRequest request, IPlatformStaffService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdateStaffRoleAsync(userId, request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdatePlatformAdminRoleRequest>()
            .Needs(P.PlatformAdmin.UsersManage);
        staff.MapPatch("/{userId:guid}/status", async (Guid userId, SetPlatformAdminStatusRequest request, IPlatformStaffService svc, HttpContext http, CancellationToken ct)
            => (await svc.SetStaffActiveStatusAsync(userId, request, ct)).ToHttpResult(http))
            .Needs(P.PlatformAdmin.UsersManage);

        staff.MapPost("/{userId:guid}/reset-mfa", async (Guid userId, IPlatformStaffService svc, HttpContext http, CancellationToken ct)
            => (await svc.ResetStaffMfaAsync(userId, ct)).ToHttpResult(http))
            .Needs(P.PlatformAdmin.UsersManage);

        var roles = admin.MapGroup("/roles").WithTags("Platform Admin — Staff & Roles");
        roles.MapGet("/", async (IPlatformAdminRoleService svc, CancellationToken ct)
            => Results.Ok(await svc.ListRolesAsync(ct)))
            .Needs(P.PlatformAdmin.UsersView);
        roles.MapGet("/permissions-catalog", (IPlatformAdminRoleService svc)
            => Results.Ok(svc.GetPlatformPermissionsCatalog()))
            .Needs(P.PlatformAdmin.UsersView);
        roles.MapPost("/", async (SavePlatformAdminRoleRequest request, IPlatformAdminRoleService svc, HttpContext http, CancellationToken ct)
            => (await svc.CreateRoleAsync(request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<SavePlatformAdminRoleRequest>()
            .Needs(P.PlatformAdmin.RolesManage);
        roles.MapPut("/{roleId:guid}", async (Guid roleId, SavePlatformAdminRoleRequest request, IPlatformAdminRoleService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdateRoleAsync(roleId, request, ct)).ToHttpResult(http))
            .ValidateRequest<SavePlatformAdminRoleRequest>()
            .Needs(P.PlatformAdmin.RolesManage);
        roles.MapDelete("/{roleId:guid}", async (Guid roleId, IPlatformAdminRoleService svc, HttpContext http, CancellationToken ct)
            => (await svc.DeleteRoleAsync(roleId, ct)).ToHttpResult(http))
            .Needs(P.PlatformAdmin.RolesManage);

        // 4. System Monitoring, Failed Webhooks DLQ, Immutable Audit Logs & Settings
        var sys = admin.MapGroup("/system").WithTags("Platform Admin — System Operations");
        sys.MapGet("/health", async (IPlatformSystemMonitoringService svc, CancellationToken ct)
            => Results.Ok(await svc.GetSystemHealthAsync(ct)))
            .Needs(P.PlatformAdmin.JobsView);
        sys.MapGet("/webhooks-dlq", async (byte? status, Guid? developerId, int? page, int? pageSize, IPlatformSystemMonitoringService svc, CancellationToken ct)
            => Results.Ok(await svc.ListFailedWebhooksAsync(status, developerId, page ?? 1, pageSize ?? 25, ct)))
            .Needs(P.PlatformAdmin.WebhooksDlqManage);
        sys.MapPost("/webhooks-dlq/{deliveryId:guid}/replay", async (Guid deliveryId, IPlatformSystemMonitoringService svc, HttpContext http, CancellationToken ct)
            => (await svc.ReplayWebhookAsync(deliveryId, ct)).ToHttpResult(http))
            .Needs(P.PlatformAdmin.WebhooksDlqManage);
        sys.MapGet("/audit-logs", async (
            string? search,
            string? action,
            string? entityType,
            ActorType? actorType,
            DateTime? fromUtc,
            DateTime? toUtc,
            int? page,
            int? pageSize,
            IPlatformSystemMonitoringService svc,
            CancellationToken ct)
            => Results.Ok(await svc.ListAuditLogsAsync(search, action, entityType, actorType, fromUtc, toUtc, page ?? 1, pageSize ?? 30, ct)))
            .Needs(P.PlatformAdmin.AuditView);
        sys.MapGet("/settings", async (IPlatformSystemMonitoringService svc, CancellationToken ct)
            => Results.Ok(await svc.ListSettingsAsync(ct)))
            .Needs(P.PlatformAdmin.SettingsManage);
        sys.MapPut("/settings/{key}", async (string key, UpdatePlatformSettingRequest request, IPlatformSystemMonitoringService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdateSettingAsync(key, request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdatePlatformSettingRequest>()
            .Needs(P.PlatformAdmin.SettingsManage);

        return v1;
    }

    private static RouteHandlerBuilder Needs(this RouteHandlerBuilder route, string permission)
        => route.RequireAuthorization(P.PolicyNameFor(permission));
}

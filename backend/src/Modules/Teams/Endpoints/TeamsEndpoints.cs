using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Infrastructure.Http;
using Platform.Modules.Teams.Application;
using Platform.Modules.Teams.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Teams.Endpoints;

internal static class TeamsEndpoints
{
    public static RouteGroupBuilder MapTeamsModuleEndpoints(this RouteGroupBuilder v1Group)
    {
        var team = v1Group.MapGroup("/team").WithTags("Team Management & Permission Builder");

        // --- Permission Catalog & Caller's Live Effective Permissions ---
        team.MapGet("/permissions/catalog", (ITenantContext tenantContext) =>
            Results.Ok(P.GetForCompanyType(tenantContext.CompanyType)))
        .RequireAuthorization()
        .WithName("GetPermissionsCatalog");

        team.MapGet("/my-permissions", async (
            ITenantContext tenantContext,
            IPermissionEvaluator evaluator,
            ICompanyEntitlementReader entitlements,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.UserId.HasValue)
            {
                return Results.Unauthorized();
            }

            var set = await evaluator.GetEffectivePermissionsAsync(
                tenantContext.UserId.Value,
                tenantContext.TenantId,
                tenantContext.ActorType,
                tenantContext.CompanyType,
                cancellationToken);

            if (set is null)
            {
                return Results.Forbid();
            }

            // Everyone in the company needs to know what the plan locks, not only who may pay.
            var isCompany = tenantContext.CompanyType is CompanyType.Developer or CompanyType.Brokerage;
            var lockedFeatures = isCompany && set.TenantId is { } companyId
                ? (await entitlements.GetAsync(companyId, cancellationToken)).LockedFeatures
                : [];
            return Results.Ok(new MyPermissionsResponse(
                set.UserId,
                set.TenantId,
                set.ActorType,
                set.CompanyType,
                set.DataScope,
                set.TeamId,
                set.IsCompanyOwner,
                set.Permissions.OrderBy(k => k).ToList(),
                lockedFeatures));
        })
        .RequireAuthorization()
        .WithName("GetMyEffectivePermissions");

        MapGroupEndpoints(team);
        MapInvitationEndpoints(team);
        MapMemberEndpoints(team);
        MapRoleEndpoints(team);

        return v1Group;
    }

    private static void MapGroupEndpoints(RouteGroupBuilder team)
    {
        team.MapGet("/groups", async (
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.ListTeamsAsync(cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Team.View))
        .WithName("ListTeamGroups");

        team.MapPost("/groups", async (
            CreateTeamGroupRequest request,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.CreateTeamAsync(request, httpContext.GetClientIp(), cancellationToken))
                .ToCreatedResult(t => $"/api/v1/team/groups/{t.Id}", httpContext))
        .ValidateRequest<CreateTeamGroupRequest>()
        .RequireAuthorization(P.PolicyNameFor(P.Team.Edit))
        .WithName("CreateTeamGroup");

        team.MapPut("/groups/{teamId:guid}", async (
            Guid teamId,
            UpdateTeamGroupRequest request,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.UpdateTeamAsync(teamId, request, httpContext.GetClientIp(), cancellationToken)).ToHttpResult(httpContext))
        .ValidateRequest<UpdateTeamGroupRequest>()
        .RequireAuthorization(P.PolicyNameFor(P.Team.Edit))
        .WithName("UpdateTeamGroup");

        team.MapDelete("/groups/{teamId:guid}", async (
            Guid teamId,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.DeleteTeamAsync(teamId, httpContext.GetClientIp(), cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Team.Edit))
        .WithName("DeleteTeamGroup");
    }

    private static void MapInvitationEndpoints(RouteGroupBuilder team)
    {
        team.MapGet("/invitations", async (
            InvitationStatus? status,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.ListInvitationsAsync(status, cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Team.View))
        .WithName("ListTeamInvitations");

        team.MapPost("/invitations", async (
            SendInvitationRequest request,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.SendInvitationAsync(request, httpContext.GetClientIp(), cancellationToken);
            return res.IsSuccess
                ? Results.Created($"/api/v1/team/invitations/{res.Value.Invitation.Id}", res.Value.Invitation)
                : res.Error.ToProblemResult(httpContext);
        })
        .ValidateRequest<SendInvitationRequest>()
        .RequireAuthorization(P.PolicyNameFor(P.Team.Invite))
        .WithName("SendTeamInvitation");

        team.MapPost("/invitations/{invitationId:guid}/resend", async (
            Guid invitationId,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.ResendInvitationAsync(invitationId, httpContext.GetClientIp(), cancellationToken);
            return res.IsSuccess
                ? Results.Ok(res.Value.Invitation)
                : res.Error.ToProblemResult(httpContext);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.Invite))
        .WithName("ResendTeamInvitation");

        team.MapDelete("/invitations/{invitationId:guid}", async (
            Guid invitationId,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.CancelInvitationAsync(invitationId, httpContext.GetClientIp(), cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Team.Invite))
        .WithName("CancelTeamInvitation");

        team.MapPost("/invitations/accept", async (
            AcceptInvitationRequest request,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.AcceptInvitationAsync(request, httpContext.GetClientIp(), cancellationToken))
                .ToCreatedResult(r => $"/api/v1/team/members/{r.MembershipId}", httpContext))
        .ValidateRequest<AcceptInvitationRequest>()
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("AcceptTeamInvitation");
    }

    private static void MapMemberEndpoints(RouteGroupBuilder team)
    {
        team.MapGet("/members", async (
            MembershipStatus? status,
            Guid? roleId,
            Guid? teamId,
            string? search,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.ListMembersAsync(status, roleId, teamId, search, cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Team.View))
        .WithName("ListTeamMembers");

        team.MapGet("/members/{membershipId:guid}", async (
            Guid membershipId,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.GetMemberDetailAsync(membershipId, cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Team.View))
        .WithName("GetTeamMemberDetail");

        team.MapPatch("/members/{membershipId:guid}", async (
            Guid membershipId,
            UpdateMemberRequest request,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.UpdateMemberAsync(membershipId, request, httpContext.GetClientIp(), cancellationToken)).ToHttpResult(httpContext))
        .ValidateRequest<UpdateMemberRequest>()
        .RequireAuthorization(P.PolicyNameFor(P.Team.Edit))
        .WithName("UpdateTeamMember");

        team.MapPost("/members/{membershipId:guid}/deactivate", async (
            Guid membershipId,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.DeactivateMemberAsync(membershipId, httpContext.GetClientIp(), cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Team.Deactivate))
        .WithName("DeactivateTeamMember");

        team.MapPost("/members/{membershipId:guid}/reactivate", async (
            Guid membershipId,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.ReactivateMemberAsync(membershipId, httpContext.GetClientIp(), cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Team.Deactivate))
        .WithName("ReactivateTeamMember");

        team.MapDelete("/members/{membershipId:guid}", async (
            Guid membershipId,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.DeleteMemberAsync(membershipId, httpContext.GetClientIp(), cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Team.Delete))
        .WithName("DeleteTeamMember");

        team.MapGet("/company-log", async (string? area, Guid? userId, int? page, int? pageSize, ICompanyLogService log, CancellationToken ct)
            => Results.Ok(await log.ListAsync(area, userId, page ?? 1, pageSize ?? 50, ct)))
            .RequireAuthorization(PlatformPermissions.PolicyNameFor(PlatformPermissions.Audit.CompanyView));

        team.MapGet("/members/{membershipId:guid}/activity", async (
            Guid membershipId,
            int? limit,
            ITeamManagementService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.GetMemberActivityAsync(membershipId, limit ?? 50, cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Team.ActivityView))
        .WithName("GetTeamMemberActivity");
    }

    private static void MapRoleEndpoints(RouteGroupBuilder team)
    {
        team.MapGet("/roles", async (
            IRoleBuilderService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.ListRolesAsync(cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Roles.View))
        .WithName("ListCompanyRoles");

        team.MapPost("/roles", async (
            CreateRoleRequest request,
            IRoleBuilderService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.CreateRoleAsync(request, httpContext.GetClientIp(), cancellationToken))
                .ToCreatedResult(r => $"/api/v1/team/roles/{r.Id}", httpContext))
        .ValidateRequest<CreateRoleRequest>()
        .RequireAuthorization(P.PolicyNameFor(P.Roles.Create))
        .RequirePlanFeature(PlanFeatures.CustomPermissions)
        .WithName("CreateCompanyRole");

        team.MapPut("/roles/{roleId:guid}", async (
            Guid roleId,
            UpdateRoleRequest request,
            IRoleBuilderService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.UpdateRoleAsync(roleId, request, httpContext.GetClientIp(), cancellationToken)).ToHttpResult(httpContext))
        .ValidateRequest<UpdateRoleRequest>()
        .RequireAuthorization(P.PolicyNameFor(P.Roles.Edit))
        .RequirePlanFeature(PlanFeatures.CustomPermissions)
        .WithName("UpdateCompanyRole");

        team.MapDelete("/roles/{roleId:guid}", async (
            Guid roleId,
            IRoleBuilderService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.DeleteRoleAsync(roleId, httpContext.GetClientIp(), cancellationToken)).ToHttpResult(httpContext))
        .RequireAuthorization(P.PolicyNameFor(P.Roles.Delete))
        .WithName("DeleteCompanyRole");

        team.MapPut("/members/{membershipId:guid}/permission-overrides", async (
            Guid membershipId,
            SetPermissionOverridesRequest request,
            IRoleBuilderService svc,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
            (await svc.SetPermissionOverridesAsync(membershipId, request, httpContext.GetClientIp(), cancellationToken)).ToHttpResult(httpContext))
        .ValidateRequest<SetPermissionOverridesRequest>()
        .RequireAuthorization(P.PolicyNameFor(P.Roles.AssignPermissions))
        .RequirePlanFeature(PlanFeatures.CustomPermissions)
        .WithName("SetMemberPermissionOverrides");
    }
}

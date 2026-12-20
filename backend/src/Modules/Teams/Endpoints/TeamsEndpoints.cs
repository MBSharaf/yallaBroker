using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;
using Platform.Modules.Teams.Application;
using Platform.Modules.Teams.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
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
        {
            var items = P.GetForCompanyType(tenantContext.CompanyType);
            return Results.Ok(items);
        })
        .RequireAuthorization()
        .WithName("GetPermissionsCatalog");

        team.MapGet("/my-permissions", async (
            ITenantContext tenantContext,
            IPermissionEvaluator evaluator,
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

            return Results.Ok(new MyPermissionsResponse(
                set.UserId,
                set.TenantId,
                set.ActorType,
                set.CompanyType,
                set.DataScope,
                set.TeamId,
                set.IsCompanyOwner,
                set.Permissions.OrderBy(k => k).ToList()));
        })
        .RequireAuthorization()
        .WithName("GetMyEffectivePermissions");

        // --- Sub-Teams / Groups ---
        team.MapGet("/groups", async (
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.ListTeamsAsync(cancellationToken);
            return res.IsSuccess ? Results.Ok(res.Value) : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.View))
        .WithName("ListTeamGroups");

        team.MapPost("/groups", async (
            CreateTeamGroupRequest request,
            IValidator<CreateTeamGroupRequest> validator,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var err = await ValidateAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (err is not null) return err;

            var res = await svc.CreateTeamAsync(request, GetIp(httpContext), cancellationToken);
            return res.IsSuccess
                ? Results.Created($"/api/v1/team/groups/{res.Value.Id}", res.Value)
                : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.Edit))
        .WithName("CreateTeamGroup");

        team.MapPut("/groups/{teamId:guid}", async (
            Guid teamId,
            UpdateTeamGroupRequest request,
            IValidator<UpdateTeamGroupRequest> validator,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var err = await ValidateAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (err is not null) return err;

            var res = await svc.UpdateTeamAsync(teamId, request, GetIp(httpContext), cancellationToken);
            return res.IsSuccess ? Results.Ok(res.Value) : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.Edit))
        .WithName("UpdateTeamGroup");

        team.MapDelete("/groups/{teamId:guid}", async (
            Guid teamId,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.DeleteTeamAsync(teamId, GetIp(httpContext), cancellationToken);
            return res.IsSuccess ? Results.NoContent() : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.Edit))
        .WithName("DeleteTeamGroup");

        // --- Invitations ---
        team.MapGet("/invitations", async (
            InvitationStatus? status,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.ListInvitationsAsync(status, cancellationToken);
            return res.IsSuccess ? Results.Ok(res.Value) : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.View))
        .WithName("ListTeamInvitations");

        team.MapPost("/invitations", async (
            SendInvitationRequest request,
            IValidator<SendInvitationRequest> validator,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var err = await ValidateAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (err is not null) return err;

            var res = await svc.SendInvitationAsync(request, GetIp(httpContext), cancellationToken);
            return res.IsSuccess
                ? Results.Created($"/api/v1/team/invitations/{res.Value.Invitation.Id}", res.Value.Invitation)
                : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.Invite))
        .WithName("SendTeamInvitation");

        team.MapPost("/invitations/{invitationId:guid}/resend", async (
            Guid invitationId,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.ResendInvitationAsync(invitationId, GetIp(httpContext), cancellationToken);
            return res.IsSuccess ? Results.Ok(res.Value.Invitation) : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.Invite))
        .WithName("ResendTeamInvitation");

        team.MapDelete("/invitations/{invitationId:guid}", async (
            Guid invitationId,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.CancelInvitationAsync(invitationId, GetIp(httpContext), cancellationToken);
            return res.IsSuccess ? Results.NoContent() : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.Invite))
        .WithName("CancelTeamInvitation");

        team.MapPost("/invitations/accept", async (
            AcceptInvitationRequest request,
            IValidator<AcceptInvitationRequest> validator,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var err = await ValidateAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (err is not null) return err;

            var res = await svc.AcceptInvitationAsync(request, GetIp(httpContext), cancellationToken);
            return res.IsSuccess
                ? Results.Created($"/api/v1/team/members/{res.Value.MembershipId}", res.Value)
                : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("AcceptTeamInvitation");

        // --- Members ---
        team.MapGet("/members", async (
            MembershipStatus? status,
            Guid? roleId,
            Guid? teamId,
            string? search,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.ListMembersAsync(status, roleId, teamId, search, cancellationToken);
            return res.IsSuccess ? Results.Ok(res.Value) : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.View))
        .WithName("ListTeamMembers");

        team.MapGet("/members/{membershipId:guid}", async (
            Guid membershipId,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.GetMemberDetailAsync(membershipId, cancellationToken);
            return res.IsSuccess ? Results.Ok(res.Value) : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.View))
        .WithName("GetTeamMemberDetail");

        team.MapPatch("/members/{membershipId:guid}", async (
            Guid membershipId,
            UpdateMemberRequest request,
            IValidator<UpdateMemberRequest> validator,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var err = await ValidateAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (err is not null) return err;

            var res = await svc.UpdateMemberAsync(membershipId, request, GetIp(httpContext), cancellationToken);
            return res.IsSuccess ? Results.Ok(res.Value) : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.Edit))
        .WithName("UpdateTeamMember");

        team.MapPost("/members/{membershipId:guid}/deactivate", async (
            Guid membershipId,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.DeactivateMemberAsync(membershipId, GetIp(httpContext), cancellationToken);
            return res.IsSuccess ? Results.NoContent() : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.Deactivate))
        .WithName("DeactivateTeamMember");

        team.MapPost("/members/{membershipId:guid}/reactivate", async (
            Guid membershipId,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.ReactivateMemberAsync(membershipId, GetIp(httpContext), cancellationToken);
            return res.IsSuccess ? Results.NoContent() : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.Deactivate))
        .WithName("ReactivateTeamMember");

        team.MapDelete("/members/{membershipId:guid}", async (
            Guid membershipId,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.DeleteMemberAsync(membershipId, GetIp(httpContext), cancellationToken);
            return res.IsSuccess ? Results.NoContent() : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.Delete))
        .WithName("DeleteTeamMember");

        team.MapGet("/members/{membershipId:guid}/activity", async (
            Guid membershipId,
            int? limit,
            ITeamManagementService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.GetMemberActivityAsync(membershipId, limit ?? 50, cancellationToken);
            return res.IsSuccess ? Results.Ok(res.Value) : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Team.ActivityView))
        .WithName("GetTeamMemberActivity");

        // --- Roles & Flexible Permission Builder ---
        team.MapGet("/roles", async (
            IRoleBuilderService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.ListRolesAsync(cancellationToken);
            return res.IsSuccess ? Results.Ok(res.Value) : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Roles.View))
        .WithName("ListCompanyRoles");

        team.MapPost("/roles", async (
            CreateRoleRequest request,
            IValidator<CreateRoleRequest> validator,
            IRoleBuilderService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var err = await ValidateAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (err is not null) return err;

            var res = await svc.CreateRoleAsync(request, GetIp(httpContext), cancellationToken);
            return res.IsSuccess
                ? Results.Created($"/api/v1/team/roles/{res.Value.Id}", res.Value)
                : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Roles.Create))
        .WithName("CreateCompanyRole");

        team.MapPut("/roles/{roleId:guid}", async (
            Guid roleId,
            UpdateRoleRequest request,
            IValidator<UpdateRoleRequest> validator,
            IRoleBuilderService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var err = await ValidateAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (err is not null) return err;

            var res = await svc.UpdateRoleAsync(roleId, request, GetIp(httpContext), cancellationToken);
            return res.IsSuccess ? Results.Ok(res.Value) : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Roles.Edit))
        .WithName("UpdateCompanyRole");

        team.MapDelete("/roles/{roleId:guid}", async (
            Guid roleId,
            IRoleBuilderService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var res = await svc.DeleteRoleAsync(roleId, GetIp(httpContext), cancellationToken);
            return res.IsSuccess ? Results.NoContent() : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Roles.Delete))
        .WithName("DeleteCompanyRole");

        team.MapPut("/members/{membershipId:guid}/permission-overrides", async (
            Guid membershipId,
            SetPermissionOverridesRequest request,
            IValidator<SetPermissionOverridesRequest> validator,
            IRoleBuilderService svc,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var err = await ValidateAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (err is not null) return err;

            var res = await svc.SetPermissionOverridesAsync(membershipId, request, GetIp(httpContext), cancellationToken);
            return res.IsSuccess ? Results.Ok(res.Value) : ToProblem(res.Error, httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(P.PolicyNameFor(P.Roles.AssignPermissions))
        .WithName("SetMemberPermissionOverrides");

        return v1Group;
    }

    private static async Task<IResult?> ValidateAsync<T>(
        T request,
        IValidator<T> validator,
        HttpContext httpContext,
        string correlationId,
        CancellationToken cancellationToken)
    {
        var result = await validator.ValidateAsync(request, cancellationToken);
        if (result.IsValid) return null;

        var errors = result.Errors
            .GroupBy(e => e.PropertyName)
            .ToDictionary(g => g.Key, g => g.Select(e => e.ErrorMessage).Distinct().ToArray());

        return ToProblem(Error.Validation("VALIDATION_FAILED", "One or more validation errors occurred.", errors), httpContext, correlationId);
    }

    private static IResult ToProblem(Error error, HttpContext httpContext, string correlationId)
    {
        var (status, title) = error.Type switch
        {
            ErrorType.Validation => (StatusCodes.Status400BadRequest, "Validation error"),
            ErrorType.NotFound => (StatusCodes.Status404NotFound, "Resource not found"),
            ErrorType.Conflict => (StatusCodes.Status409Conflict, "Conflict"),
            ErrorType.Unauthorized => (StatusCodes.Status401Unauthorized, "Unauthorized"),
            ErrorType.Forbidden => (StatusCodes.Status403Forbidden, "Forbidden"),
            _ => (StatusCodes.Status500InternalServerError, "Server error")
        };

        var problem = new ProblemDetails
        {
            Type = $"https://api.realestate-b2b.local/errors/{error.Code.ToLowerInvariant().Replace('_', '-')}",
            Title = title,
            Status = status,
            Detail = error.Message,
            Instance = httpContext.Request.Path
        };
        problem.Extensions["errorCode"] = error.Code;
        problem.Extensions["correlationId"] = correlationId;
        if (error.ValidationErrors is not null)
        {
            problem.Extensions["errors"] = error.ValidationErrors;
        }

        return Results.Problem(problem);
    }

    private static string? GetIp(HttpContext ctx) => ctx.Connection.RemoteIpAddress?.ToString();
}

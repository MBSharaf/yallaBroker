using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Infrastructure.Http;
using Platform.Modules.Brokerage.Application;
using Platform.Shared.Contracts;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Brokerage.Endpoints;

public static class BrokerageEndpoints
{
    public static RouteGroupBuilder MapBrokerageModuleEndpoints(this RouteGroupBuilder v1)
    {
        var group = v1.MapGroup("/brokerage")
            .WithTags("Brokerage Workspace")
            .RequireAuthorization("BrokerageOnly");

        group.MapGet("/overview", async (IBrokerageWorkspaceService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetOverviewAsync(ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Marketplace.View));

        group.MapGet("/workspace", async (IBrokerageWorkspaceService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetPersonalWorkspaceAsync(ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Marketplace.View));

        group.MapGet("/team-activity", async (Guid? userId, int? limit, IBrokerageWorkspaceService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetTeamActivityAsync(userId, limit ?? 25, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Team.ActivityView))
            .RequirePlanFeature(PlanFeatures.TeamSupervision);

        group.MapGet("/profile", async (IBrokerageProfileService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetProfileAsync(ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Company.ProfileView));

        group.MapPut("/profile", async (UpdateBrokerageProfileRequest request, IBrokerageProfileService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdateProfileAsync(request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdateBrokerageProfileRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Company.ProfileEdit));

        return v1;
    }
}

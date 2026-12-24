using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Http;
using Platform.Modules.Marketplace.Application;
using Platform.Modules.Marketplace.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Marketplace.Endpoints;

internal static class MarketplaceEndpoints
{
    public static RouteGroupBuilder MapMarketplaceModuleEndpoints(this RouteGroupBuilder v1)
    {
        var mkt = v1.MapGroup("/marketplace").WithTags("Marketplace").AddEndpointFilter(BrokeragesOnly);

        mkt.MapGet("/overview", async (IMarketplaceDiscoveryService svc, CancellationToken ct)
            => Results.Ok(await svc.GetOverviewAsync(ct))).Needs(P.Marketplace.View);

        mkt.MapGet("/developers", async (string? search, int? page, int? pageSize, IMarketplaceCatalogReader catalog, CancellationToken ct)
            => Results.Ok(await catalog.ListDevelopersAsync(search, page ?? 1, pageSize ?? 20, ct))).Needs(P.Marketplace.View);

        mkt.MapGet("/developers/{developerId:guid}", async (Guid developerId, IMarketplaceCatalogReader catalog, HttpContext http, CancellationToken ct) =>
        {
            var profile = await catalog.GetDeveloperProfileAsync(developerId, ct);
            return profile is null ? MarketplaceErrors.TargetNotFound.ToProblemResult(http) : Results.Ok(profile);
        }).Needs(P.Marketplace.View);

        mkt.MapGet("/projects", async ([AsParameters] ProjectSearchQuery q, IMarketplaceCatalogReader catalog, CancellationToken ct)
            => Results.Ok(await catalog.SearchProjectsAsync(
                new MarketplaceProjectFilter(q.Search, q.DeveloperId, q.City, q.District, q.ProjectType, q.MinPrice, q.MaxPrice, q.HasOffersOnly ?? false, q.EarlyAccessOnly ?? false, q.SortBy, q.Page ?? 1, q.PageSize ?? 20), ct)))
            .Needs(P.Marketplace.View);

        mkt.MapGet("/projects/{projectId:guid}", async (Guid projectId, IMarketplaceCatalogReader catalog, UnitCommissionTags tags, HttpContext http, CancellationToken ct) =>
        {
            var detail = await catalog.GetProjectDetailAsync(projectId, ct);
            return detail is null
                ? MarketplaceErrors.TargetNotFound.ToProblemResult(http)
                : Results.Ok(detail with { Units = await tags.AddAsync(detail.Units, ct) });
        }).Needs(P.Marketplace.View);

        mkt.MapGet("/units", async ([AsParameters] UnitSearchQuery q, IMarketplaceCatalogReader catalog, UnitCommissionTags tags, CancellationToken ct) =>
        {
            var found = await catalog.SearchUnitsAsync(
                new MarketplaceUnitFilter(q.Search, q.DeveloperId, q.ProjectId, q.City, q.District, q.ProjectType, q.UnitType, q.MinPrice, q.MaxPrice, q.MinArea, q.MaxArea, q.Bedrooms, q.Status, q.HasOffersOnly ?? false, q.EarlyAccessOnly ?? false, q.SortBy, q.Page ?? 1, q.PageSize ?? 24), ct);
            return Results.Ok(found with { Items = await tags.AddAsync(found.Items, ct) });
        }).Needs(P.Marketplace.View);

        mkt.MapGet("/units/{unitId:guid}", async (Guid unitId, IMarketplaceCatalogReader catalog, UnitCommissionTags tags, HttpContext http, CancellationToken ct) =>
        {
            var detail = await catalog.GetUnitDetailAsync(unitId, ct);
            return detail is null
                ? MarketplaceErrors.TargetNotFound.ToProblemResult(http)
                : Results.Ok(detail with { Summary = (await tags.AddAsync([detail.Summary], ct))[0] });
        }).Needs(P.Marketplace.View);

        mkt.MapGet("/units/{unitId:guid}/share-card", async (Guid unitId, IMarketplaceCatalogReader catalog, HttpContext http, CancellationToken ct) =>
        {
            var card = await catalog.GetUnitShareCardAsync(unitId, ct);
            return card is null ? MarketplaceErrors.TargetNotFound.ToProblemResult(http) : Results.Ok(card);
        }).Needs(P.Marketplace.ShareCard);

        mkt.MapGet("/offers", async (Guid? developerId, Guid? projectId, int? page, int? pageSize, IMarketplaceCatalogReader catalog, CancellationToken ct)
            => Results.Ok(await catalog.ListActiveOffersAsync(developerId, projectId, page ?? 1, pageSize ?? 20, ct))).Needs(P.Marketplace.View);

        mkt.MapGet("/communities", async (IMarketplaceCommunityService svc, CancellationToken ct)
            => Results.Ok(await svc.ListActiveAsync(ct))).Needs(P.Marketplace.View);

        mkt.MapGet("/communities/{slug}", async (string slug, int? page, int? pageSize, IMarketplaceCommunityService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetDetailBySlugAsync(slug, page ?? 1, pageSize ?? 20, ct)).ToHttpResult(http)).Needs(P.Marketplace.View);

        mkt.MapGet("/feed", async (Guid? communityId, Guid? developerId, byte? postType, int? page, int? pageSize, IMarketplaceDiscoveryService svc, CancellationToken ct)
            => Results.Ok(await svc.GetFeedAsync(communityId, developerId, postType, page ?? 1, pageSize ?? 20, ct))).Needs(P.Marketplace.View);

        mkt.MapGet("/saved", async (IMarketplaceSavedService svc, CancellationToken ct)
            => Results.Ok(await svc.ListAsync(ct))).Needs(P.Marketplace.SavedManage);

        mkt.MapPost("/saved", async (SaveItemRequest request, IMarketplaceSavedService svc, HttpContext http, CancellationToken ct)
            => (await svc.SaveAsync(request, ct)).ToHttpResult(http)).ValidateRequest<SaveItemRequest>().Needs(P.Marketplace.SavedManage);

        mkt.MapDelete("/saved/{targetKind}/{targetId:guid}", async (SavedTargetKind targetKind, Guid targetId, IMarketplaceSavedService svc, HttpContext http, CancellationToken ct)
            => (await svc.RemoveAsync(targetKind, targetId, ct)).ToHttpResult(http)).Needs(P.Marketplace.SavedManage);

        mkt.MapPost("/sponsored/{campaignId:guid}/impression", async (Guid campaignId, ISponsoredSlotService svc, CancellationToken ct) =>
        {
            await svc.RecordImpressionAsync(campaignId, ct);
            return Results.NoContent();
        }).Needs(P.Marketplace.View);

        mkt.MapPost("/sponsored/{campaignId:guid}/click", async (Guid campaignId, ISponsoredSlotService svc, CancellationToken ct) =>
        {
            await svc.RecordClickAsync(campaignId, ct);
            return Results.NoContent();
        }).Needs(P.Marketplace.View);

        // Developer community listing & post-to-community assignment
        v1.MapGet("/developer/communities", async (IMarketplaceCommunityService svc, CancellationToken ct)
            => Results.Ok(await svc.ListActiveAsync(ct))).WithTags("Developer Workspace").Needs(P.Posts.View);

        v1.MapPut("/developer/posts/{postId:guid}/communities", async (Guid postId, AssignPostCommunitiesRequest request, IMarketplaceCommunityService svc, HttpContext http, CancellationToken ct)
            => (await svc.AssignPostCommunitiesAsync(postId, request, ct)).ToHttpResult(http))
            .WithTags("Developer Workspace").ValidateRequest<AssignPostCommunitiesRequest>().Needs(P.Posts.Publish);

        v1.MapGet("/developer/campaigns", async (IDeveloperCampaignService svc, CancellationToken ct)
            => Results.Ok(await svc.ListMineAsync(ct))).WithTags("Developer Workspace").Needs(P.Projects.View);

        // Platform Admin: Communities CRUD & Pinning
        var adminCommunities = v1.MapGroup("/admin/communities").WithTags("Platform Admin — Communities");
        adminCommunities.MapGet("/", async (IMarketplaceCommunityService svc, CancellationToken ct)
            => Results.Ok(await svc.ListAllForAdminAsync(ct))).Needs(P.PlatformAdmin.CommunitiesView);
        adminCommunities.MapPost("/", async (SaveCommunityRequest request, IMarketplaceCommunityService svc, HttpContext http, CancellationToken ct)
            => (await svc.CreateAsync(request, ct)).ToHttpResult(http, created: true)).ValidateRequest<SaveCommunityRequest>().Needs(P.PlatformAdmin.CommunitiesCreate);
        adminCommunities.MapPut("/{id:guid}", async (Guid id, SaveCommunityRequest request, IMarketplaceCommunityService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdateAsync(id, request, ct)).ToHttpResult(http)).ValidateRequest<SaveCommunityRequest>().Needs(P.PlatformAdmin.CommunitiesEdit);
        adminCommunities.MapDelete("/{id:guid}", async (Guid id, IMarketplaceCommunityService svc, HttpContext http, CancellationToken ct)
            => (await svc.ArchiveAsync(id, ct)).ToHttpResult(http)).Needs(P.PlatformAdmin.CommunitiesDelete);
        adminCommunities.MapPost("/{communityId:guid}/posts/{postId:guid}/pin", async (Guid communityId, Guid postId, PinPostRequest request, IMarketplaceCommunityService svc, HttpContext http, CancellationToken ct)
            => (await svc.PinPostAsync(communityId, postId, request, ct)).ToHttpResult(http)).Needs(P.PlatformAdmin.CommunitiesPin);

        // Platform Admin: Sponsored / Launch Boost Slot Campaigns
        var adminCampaigns = v1.MapGroup("/admin/sponsored-campaigns")
            .RequireAuthorization("PlatformAdminOnly")
            .WithTags("Platform Admin — Sponsored Slots");
        adminCampaigns.MapGet("/", async (int? page, int? pageSize, SponsoredCampaignStatus? status, ISponsoredSlotService svc, CancellationToken ct)
            => Results.Ok(await svc.ListForAdminAsync(page ?? 1, pageSize ?? 25, status, ct))).Needs(P.PlatformAdmin.CampaignsView);
        adminCampaigns.MapGet("/eligible-targets", async (string? search, int? take, ICatalogAdminBridge catalogAdmin, CancellationToken ct)
            => Results.Ok(await catalogAdmin.ListSponsorableProjectsAsync(search, take ?? 50, ct))).Needs(P.PlatformAdmin.CampaignsView);
        adminCampaigns.MapPost("/", async (CreateSponsoredCampaignRequest request, ISponsoredSlotService svc, HttpContext http, CancellationToken ct)
            => (await svc.CreateAsync(request, ct)).ToHttpResult(http, created: true)).ValidateRequest<CreateSponsoredCampaignRequest>().Needs(P.PlatformAdmin.CampaignsCreate);
        adminCampaigns.MapPut("/{campaignId:guid}", async (Guid campaignId, UpdateSponsoredCampaignRequest request, ISponsoredSlotService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdateAsync(campaignId, request, ct)).ToHttpResult(http)).ValidateRequest<UpdateSponsoredCampaignRequest>().Needs(P.PlatformAdmin.CampaignsEdit);
        adminCampaigns.MapPatch("/{campaignId:guid}/status", async (Guid campaignId, UpdateCampaignStatusRequest request, ISponsoredSlotService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdateStatusAsync(campaignId, request, ct)).ToHttpResult(http)).Needs(P.PlatformAdmin.CampaignsActivateStop);
        adminCampaigns.MapGet("/{campaignId:guid}/analytics", async (Guid campaignId, ISponsoredSlotService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetAnalyticsAsync(campaignId, ct)).ToHttpResult(http)).Needs(P.PlatformAdmin.CampaignsAnalyticsView);
        adminCampaigns.MapGet("/{campaignId:guid}/analytics/export", async (Guid campaignId, ISponsoredSlotService svc, HttpContext http, CancellationToken ct) =>
        {
            var result = await svc.ExportAnalyticsCsvAsync(campaignId, ct);
            if (result.IsFailure)
            {
                return result.Error.ToProblemResult(http);
            }

            var (fileName, csv) = result.Value;
            return Results.File(System.Text.Encoding.UTF8.GetBytes(csv), "text/csv; charset=utf-8", fileName);
        }).Needs(P.PlatformAdmin.CampaignsAnalyticsView);

        return v1;
    }

    public sealed record ProjectSearchQuery(
        string? Search, Guid? DeveloperId, string? City, string? District, byte? ProjectType,
        decimal? MinPrice, decimal? MaxPrice, bool? HasOffersOnly, bool? EarlyAccessOnly,
        string? SortBy, int? Page, int? PageSize);

    public sealed record UnitSearchQuery(
        string? Search, Guid? DeveloperId, Guid? ProjectId, string? City, string? District,
        byte? ProjectType, byte? UnitType, decimal? MinPrice, decimal? MaxPrice,
        decimal? MinArea, decimal? MaxArea, int? Bedrooms, byte? Status,
        bool? HasOffersOnly, bool? EarlyAccessOnly, string? SortBy, int? Page, int? PageSize);

    private static RouteHandlerBuilder Needs(this RouteHandlerBuilder route, string permission)
        => route.RequireAuthorization(P.PolicyNameFor(permission));

    private static ValueTask<object?> BrokeragesOnly(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var tenant = context.HttpContext.RequestServices.GetRequiredService<ITenantContext>();
        return tenant is { TenantId: not null, CompanyType: CompanyType.Brokerage }
            ? next(context)
            : ValueTask.FromResult<object?>(MarketplaceErrors.Forbidden.ToProblemResult(context.HttpContext));
    }
}

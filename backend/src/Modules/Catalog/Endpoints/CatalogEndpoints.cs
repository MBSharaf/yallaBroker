using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Http;
using Platform.Infrastructure.Spreadsheets;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Application.Drawings;
using Platform.Modules.Catalog.Application.Import;
using Platform.Modules.Catalog.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Catalog.Endpoints;

internal static class CatalogEndpoints
{
    /// <summary>Multipart framing around the largest price sheet.</summary>
    private const long MaxUploadBytes = SheetReader.MaxFileBytes + 64 * 1024;

    public static RouteGroupBuilder MapCatalogModuleEndpoints(this RouteGroupBuilder v1)
    {
        var open = v1.MapGroup("/public").AllowAnonymous().WithTags("Public");
        open.MapGet("/projects/{id:guid}", async (Guid id, PublicListing listing, HttpContext http, CancellationToken ct)
            => (await listing.ProjectAsync(id, ct)).ToHttpResult(http));
        open.MapGet("/units/{id:guid}", async (Guid id, PublicListing listing, HttpContext http, CancellationToken ct)
            => (await listing.UnitAsync(id, ct)).ToHttpResult(http));
        open.MapGet("/projects/{id:guid}/cover", async (Guid id, PublicListing listing, CancellationToken ct)
            => ToPhoto(await listing.CoverAsync(CatalogAssetOwnerKind.Project, id, ct)));
        open.MapGet("/units/{id:guid}/cover", async (Guid id, PublicListing listing, CancellationToken ct)
            => ToPhoto(await listing.CoverAsync(CatalogAssetOwnerKind.Unit, id, ct)));

        var dev = v1.MapGroup("/developer").WithTags("Developer Workspace").AddEndpointFilter(DevelopersOnly);

        dev.MapGet("/overview", async (IInventoryService svc, CancellationToken ct) => Results.Ok(await svc.OverviewAsync(ct))).Needs(P.Projects.View);

        dev.MapGet("/profile", async (IDeveloperService svc, CancellationToken ct) => Results.Ok(await svc.ProfileAsync(ct))).Needs(P.Company.ProfileView);
        dev.MapPut("/profile", async (UpdateProfileRequest request, IDeveloperService svc, CancellationToken ct)
            => Results.Ok(await svc.UpdateProfileAsync(request, ct))).ValidateRequest<UpdateProfileRequest>().Needs(P.Company.ProfileEdit);

        MapProjects(dev.MapGroup("/projects"));
        MapUnits(dev.MapGroup("/units"));
        MapImports(dev);
        MapAssets(dev.MapGroup("/assets"));
        MapDrawings(v1, dev);
        MapPosts(dev.MapGroup("/posts"));
        MapOffers(dev.MapGroup("/offers"));
        MapVisibilityGrants(dev.MapGroup("/visibility-grants"));

        dev.MapGet("/price-rule", async (IPriceApprovalService svc, CancellationToken ct) => Results.Ok(await svc.RuleAsync(ct))).Needs(P.Units.View);
        dev.MapPut("/price-rule", async (PriceRuleDto request, IPriceApprovalService svc, CancellationToken ct)
            => Results.Ok(await svc.SaveRuleAsync(request, ct))).ValidateRequest<PriceRuleDto>().Needs(P.Units.PriceApprove);
        dev.MapGet("/price-approvals", async (IPriceApprovalService svc, CancellationToken ct) => Results.Ok(await svc.ListAsync(ct))).Needs(P.Units.PriceEdit);
        dev.MapPost("/price-approvals/{id:guid}/decision", async (Guid id, DecidePriceApprovalRequest request, IPriceApprovalService svc, HttpContext http, CancellationToken ct)
            => (await svc.DecideAsync(id, request, ct)).ToHttpResult(http)).ValidateRequest<DecidePriceApprovalRequest>().Needs(P.Units.PriceApprove);

        // The list and the removal stay open, so a smaller plan can still end the access it gave.
        dev.MapGet("/vip-partners", async (IDeveloperService svc, CancellationToken ct) => Results.Ok(await svc.PartnersAsync(ct))).Needs(P.Visibility.VipPartnersManage);
        dev.MapGet("/vip-partners/search", async (string? name, IDeveloperService svc, CancellationToken ct)
            => Results.Ok(await svc.SearchBrokeragesAsync(name, ct))).Needs(P.Visibility.VipPartnersManage).RequirePlanFeature(PlanFeatures.VipPartners);
        dev.MapPost("/vip-partners", async (AddVipPartnerRequest request, IDeveloperService svc, HttpContext http, CancellationToken ct)
            => (await svc.AddPartnerAsync(request.BrokerageId, ct)).ToHttpResult(http)).ValidateRequest<AddVipPartnerRequest>().Needs(P.Visibility.VipPartnersManage)
            .RequirePlanFeature(PlanFeatures.VipPartners);
        dev.MapDelete("/vip-partners/{id:guid}", async (Guid id, IDeveloperService svc, CancellationToken ct) =>
        {
            await svc.RemovePartnerAsync(id, ct);
            return Results.NoContent();
        }).Needs(P.Visibility.VipPartnersManage);

        dev.MapPost("/whatsapp-broadcast/generate", async (WhatsAppRequest request, IDeveloperService svc, HttpContext http, CancellationToken ct)
            => (await svc.WhatsAppAsync(request, ct)).ToHttpResult(http)).ValidateRequest<WhatsAppRequest>().Needs(P.Posts.WhatsappBroadcast);
        return v1;
    }

    private static void MapProjects(RouteGroupBuilder projects)
    {
        projects.MapGet("/", async (IInventoryService svc, CancellationToken ct) => Results.Ok(await svc.ProjectsAsync(ct))).Needs(P.Projects.View);
        projects.MapGet("/{id:guid}", async (Guid id, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.ProjectAsync(id, ct)).ToHttpResult(http)).Needs(P.Projects.View);
        projects.MapPost("/", async (SaveProjectRequest request, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.CreateProjectAsync(request, ct)).ToHttpResult(http, created: true)).ValidateRequest<SaveProjectRequest>().Needs(P.Projects.Create);
        projects.MapPut("/{id:guid}", async (Guid id, SaveProjectRequest request, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdateProjectAsync(id, request, ct)).ToHttpResult(http)).ValidateRequest<SaveProjectRequest>().Needs(P.Projects.Edit);
        projects.MapDelete("/{id:guid}", async (Guid id, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.DeleteProjectAsync(id, ct)).ToHttpResult(http)).Needs(P.Projects.Delete);
        projects.MapPost("/{id:guid}/status", async (Guid id, SetProjectStatusRequest request, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.SetProjectStatusAsync(id, request.Status, ct)).ToHttpResult(http)).ValidateRequest<SetProjectStatusRequest>().Needs(P.Projects.Publish);

        // The service checks which of the two visibility permissions the change needs.
        projects.MapPatch("/{id:guid}/visibility", async (Guid id, SetVisibilityRequest request, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.SetProjectVisibilityAsync(id, request, ct)).ToHttpResult(http)).Needs(P.Projects.View);
    }

    private static IResult ToPhoto(string? url) => url is null ? Results.NotFound() : Results.Redirect(url);

    private static void MapUnits(RouteGroupBuilder units)
    {
        units.MapGet("/", async ([AsParameters] UnitQuery query, IInventoryService svc, CancellationToken ct)
            => Results.Ok(await svc.UnitsAsync(new UnitFilter(query.ProjectId, (UnitStatus?)query.Status, query.Search, query.Page ?? 1, query.PageSize ?? 25), ct))).Needs(P.Units.View);
        units.MapGet("/export", async (Guid? projectId, string? lang, UnitExport export, CancellationToken ct)
            => Results.File(await export.WriteAsync(projectId, lang != "en", ct), Workbook.ContentType, "units.xlsx")).Needs(P.Units.Export);
        units.MapGet("/{id:guid}", async (Guid id, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.UnitAsync(id, ct)).ToHttpResult(http)).Needs(P.Units.View);
        units.MapGet("/{id:guid}/history", async (Guid id, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.UnitHistoryAsync(id, ct)).ToHttpResult(http)).Needs(P.Units.View);
        units.MapPost("/", async (CreateUnitRequest request, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.CreateUnitAsync(request, ct)).ToHttpResult(http, created: true)).ValidateRequest<CreateUnitRequest>().Needs(P.Units.Create);
        units.MapPut("/{id:guid}", async (Guid id, UpdateUnitRequest request, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdateUnitAsync(id, request, ct)).ToHttpResult(http)).ValidateRequest<UpdateUnitRequest>().Needs(P.Units.Edit);
        units.MapDelete("/{id:guid}", async (Guid id, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.DeleteUnitAsync(id, ct)).ToHttpResult(http)).Needs(P.Units.Delete);
        units.MapPatch("/{id:guid}/price", async (Guid id, SetPriceRequest request, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.SetPriceAsync(id, request, ct)).ToHttpResult(http)).ValidateRequest<SetPriceRequest>().Needs(P.Units.PriceEdit);
        units.MapPost("/{id:guid}/price-approvals", async (Guid id, AskPriceApprovalRequest request, IPriceApprovalService svc, HttpContext http, CancellationToken ct)
            => (await svc.AskAsync(id, request, ct)).ToHttpResult(http, created: true)).ValidateRequest<AskPriceApprovalRequest>().Needs(P.Units.PriceEdit);
        units.MapPatch("/{id:guid}/status", async (Guid id, SetUnitStatusRequest request, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.SetUnitStatusAsync(id, request, ct)).ToHttpResult(http)).ValidateRequest<SetUnitStatusRequest>().Needs(P.Units.StatusEdit);
        units.MapPatch("/{id:guid}/visibility", async (Guid id, SetVisibilityRequest request, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.SetUnitVisibilityAsync(id, request, ct)).ToHttpResult(http)).Needs(P.Units.View);
        units.MapPost("/bulk-update", async (BulkUpdateUnitsRequest request, IInventoryService svc, HttpContext http, CancellationToken ct)
            => (await svc.BulkUpdateUnitsAsync(request, ct)).ToHttpResult(http)).ValidateRequest<BulkUpdateUnitsRequest>().Needs(P.Units.View);
    }

    /// <summary>The PDF of a project, and the signed answers of the AI team that reads it.</summary>
    private static void MapDrawings(RouteGroupBuilder v1, RouteGroupBuilder dev)
    {
        dev.MapGet("/projects/{id:guid}/drawings", async (Guid id, DrawingService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetAsync(id, ct)).ToHttpResult(http)).Needs(P.Projects.View);
        dev.MapPost("/projects/{id:guid}/drawings", async (Guid id, StartDrawingsRequest request, DrawingService svc, HttpContext http, CancellationToken ct)
            => (await svc.StartAsync(id, request, ct)).ToHttpResult(http)).ValidateRequest<StartDrawingsRequest>().Needs(P.Projects.Edit);
        dev.MapPost("/drawings/{jobId:guid}/finish", async (Guid jobId, DrawingService svc, HttpContext http, CancellationToken ct)
            => (await svc.FinishAsync(jobId, ct)).ToHttpResult(http)).Needs(P.Projects.Edit);
        dev.MapPost("/drawings/{jobId:guid}/retry", async (Guid jobId, DrawingService svc, HttpContext http, CancellationToken ct)
            => (await svc.RetryAsync(jobId, ct)).ToHttpResult(http)).Needs(P.Projects.Edit);
        dev.MapDelete("/drawings/{jobId:guid}", async (Guid jobId, DrawingService svc, HttpContext http, CancellationToken ct)
            => (await svc.DeleteAsync(jobId, ct)).ToHttpResult(http)).Needs(P.Projects.Edit);

        v1.MapPost("/webhooks/ai/drawings", async (DrawingInbox inbox, HttpContext http, CancellationToken ct) =>
        {
            if (http.Request.ContentLength > DrawingInbox.MaxBodyBytes)
            {
                return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
            }

            using var reader = new StreamReader(http.Request.Body, Encoding.UTF8, detectEncodingFromByteOrderMarks: false);
            var body = await reader.ReadToEndAsync(ct);
            var headers = http.Request.Headers;
            return (await inbox.TakeAsync(headers[WebhookSigning.KeyHeader].FirstOrDefault(), headers[WebhookSigning.TimestampHeader].FirstOrDefault(),
                headers[WebhookSigning.SignatureHeader].FirstOrDefault(), body, ct)).ToHttpResult(http);
        }).AllowAnonymous().RequireRateLimiting(RateLimitPolicies.AiAgents).WithTags("AI Webhooks").WithMetadata(new RequestSizeLimitAttribute(DrawingInbox.MaxBodyBytes));
    }

    private static void MapAssets(RouteGroupBuilder assets)
    {
        assets.MapGet("/", async (CatalogAssetOwnerKind ownerKind, Guid ownerId, ICatalogAssetService svc, CancellationToken ct)
            => Results.Ok(await svc.ListAssetsAsync(ownerKind, ownerId, ct))).Needs(P.Projects.View);
        assets.MapPost("/presign", async (PresignAssetRequest request, ICatalogAssetService svc, HttpContext http, CancellationToken ct)
            => (await svc.PresignAssetAsync(request, ct)).ToHttpResult(http)).Needs(P.Projects.Edit);
        assets.MapPost("/", async (AttachAssetRequest request, ICatalogAssetService svc, HttpContext http, CancellationToken ct)
            => (await svc.AttachAssetAsync(request, ct)).ToHttpResult(http, created: true)).Needs(P.Projects.Edit);
        assets.MapDelete("/{id:guid}", async (Guid id, ICatalogAssetService svc, HttpContext http, CancellationToken ct)
            => (await svc.DeleteAssetAsync(id, ct)).ToHttpResult(http)).Needs(P.Projects.Edit);
    }

    private static void MapPosts(RouteGroupBuilder posts)
    {
        posts.MapGet("/", async (PostStatus? status, Guid? projectId, IPostService svc, CancellationToken ct)
            => Results.Ok(await svc.PostsAsync(status, projectId, ct))).Needs(P.Posts.View);
        posts.MapGet("/{id:guid}", async (Guid id, IPostService svc, HttpContext http, CancellationToken ct)
            => (await svc.PostAsync(id, ct)).ToHttpResult(http)).Needs(P.Posts.View);
        posts.MapPost("/", async (SavePostRequest request, IPostService svc, HttpContext http, CancellationToken ct)
            => (await svc.CreatePostAsync(request, ct)).ToHttpResult(http, created: true)).ValidateRequest<SavePostRequest>().Needs(P.Posts.Create);
        posts.MapPut("/{id:guid}", async (Guid id, SavePostRequest request, IPostService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdatePostAsync(id, request, ct)).ToHttpResult(http)).ValidateRequest<SavePostRequest>().Needs(P.Posts.Edit);
        posts.MapPost("/{id:guid}/status", async (Guid id, SetPostStatusRequest request, IPostService svc, HttpContext http, CancellationToken ct)
            => (await svc.SetPostStatusAsync(id, request, ct)).ToHttpResult(http)).ValidateRequest<SetPostStatusRequest>().Needs(P.Posts.Publish);
        posts.MapPatch("/{id:guid}/visibility", async (Guid id, SetVisibilityRequest request, IPostService svc, HttpContext http, CancellationToken ct)
            => (await svc.SetPostVisibilityAsync(id, request, ct)).ToHttpResult(http)).Needs(P.Posts.View);
        posts.MapDelete("/{id:guid}", async (Guid id, IPostService svc, HttpContext http, CancellationToken ct)
            => (await svc.DeletePostAsync(id, ct)).ToHttpResult(http)).Needs(P.Posts.Delete);
    }

    private static void MapOffers(RouteGroupBuilder offers)
    {
        offers.MapGet("/", async (Guid? projectId, Guid? unitId, IOfferService svc, CancellationToken ct)
            => Results.Ok(await svc.OffersAsync(projectId, unitId, ct))).Needs(P.Units.View);
        offers.MapPost("/", async (SaveOfferRequest request, IOfferService svc, HttpContext http, CancellationToken ct)
            => (await svc.CreateOfferAsync(request, ct)).ToHttpResult(http, created: true)).ValidateRequest<SaveOfferRequest>().Needs(P.Units.OffersManage);
        offers.MapPut("/{id:guid}", async (Guid id, SaveOfferRequest request, IOfferService svc, HttpContext http, CancellationToken ct)
            => (await svc.UpdateOfferAsync(id, request, ct)).ToHttpResult(http)).ValidateRequest<SaveOfferRequest>().Needs(P.Units.OffersManage);
        offers.MapPost("/{id:guid}/stop", async (Guid id, IOfferService svc, HttpContext http, CancellationToken ct)
            => (await svc.StopOfferAsync(id, ct)).ToHttpResult(http)).Needs(P.Units.OffersManage);
        offers.MapDelete("/{id:guid}", async (Guid id, IOfferService svc, HttpContext http, CancellationToken ct)
            => (await svc.DeleteOfferAsync(id, ct)).ToHttpResult(http)).Needs(P.Units.OffersManage);
    }

    private static void MapVisibilityGrants(RouteGroupBuilder grants)
    {
        grants.MapGet("/", async (VisibilityTargetKind targetKind, Guid targetId, IVisibilityGrantService svc, CancellationToken ct)
            => Results.Ok(await svc.GrantsAsync(targetKind, targetId, ct))).Needs(P.Visibility.VipPartnersManage);
        grants.MapPost("/", async (AddVisibilityGrantRequest request, IVisibilityGrantService svc, HttpContext http, CancellationToken ct)
            => (await svc.AddGrantAsync(request, ct)).ToHttpResult(http, created: true)).ValidateRequest<AddVisibilityGrantRequest>().Needs(P.Visibility.VipPartnersManage);
        grants.MapDelete("/{id:guid}", async (Guid id, IVisibilityGrantService svc, HttpContext http, CancellationToken ct)
            => (await svc.RemoveGrantAsync(id, ct)).ToHttpResult(http)).Needs(P.Visibility.VipPartnersManage);
    }

    private static void MapImports(RouteGroupBuilder dev)
    {
        // The CSRF middleware already covers cookie callers, so the form needs no second token.
        dev.MapPost("/projects/{id:guid}/price-sheet-imports", async (Guid id, IFormFile file, IImportService svc, HttpContext http, CancellationToken ct) =>
        {
            using var content = new MemoryStream();
            await file.CopyToAsync(content, ct);
            return (await svc.UploadAsync(id, file.FileName, content.ToArray(), ct)).ToHttpResult(http, created: true);
        }).DisableAntiforgery().WithMetadata(new RequestSizeLimitAttribute(MaxUploadBytes)).Needs(P.Units.ImportAi);

        var imports = dev.MapGroup("/price-sheet-imports/{id:guid}");
        imports.MapGet("/preview", async (Guid id, IImportService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetAsync(id, ct)).ToHttpResult(http)).Needs(P.Units.ImportAi);
        imports.MapPut("/mapping", async (Guid id, Dictionary<string, string> mapping, IImportService svc, HttpContext http, CancellationToken ct)
            => (await svc.RemapAsync(id, mapping, ct)).ToHttpResult(http)).Needs(P.Units.ImportAi);
        imports.MapPost("/confirm", async (Guid id, ConfirmImportRequest request, IImportService svc, HttpContext http, CancellationToken ct)
            => (await svc.ConfirmAsync(id, request.SkipErrors, ct)).ToHttpResult(http)).Needs(P.Units.ImportAi);
        imports.MapDelete("/", async (Guid id, IImportService svc, HttpContext http, CancellationToken ct)
            => (await svc.CancelAsync(id, ct)).ToHttpResult(http)).Needs(P.Units.ImportAi);
    }

    public sealed record UnitQuery(Guid? ProjectId, byte? Status, string? Search, int? Page, int? PageSize);

    private static RouteHandlerBuilder Needs(this RouteHandlerBuilder route, string permission)
        => route.RequireAuthorization(P.PolicyNameFor(permission));

    private static ValueTask<object?> DevelopersOnly(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var tenant = context.HttpContext.RequestServices.GetRequiredService<ITenantContext>();
        return tenant is { TenantId: not null, CompanyType: CompanyType.Developer }
            ? next(context)
            : ValueTask.FromResult<object?>(CatalogErrors.Forbidden.ToProblemResult(context.HttpContext));
    }
}

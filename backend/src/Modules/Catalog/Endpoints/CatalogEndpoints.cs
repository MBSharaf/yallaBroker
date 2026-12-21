using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Application.Import;
using Platform.Modules.Catalog.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Primitives;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Catalog.Endpoints;

internal static class CatalogEndpoints
{
    /// <summary>Multipart framing around the largest price sheet.</summary>
    private const long MaxUploadBytes = SheetReader.MaxFileBytes + 64 * 1024;

    public static RouteGroupBuilder MapCatalogModuleEndpoints(this RouteGroupBuilder v1)
    {
        v1.MapGet("/public/projects/{id:guid}", async (Guid id, DeveloperService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.PublicProjectAsync(id, ct), http)).AllowAnonymous().WithTags("Public");

        var dev = v1.MapGroup("/developer").WithTags("Developer Workspace").AddEndpointFilter(DevelopersOnly);

        dev.MapGet("/overview", async (InventoryService svc, CancellationToken ct) => Results.Ok(await svc.OverviewAsync(ct))).Needs(P.Projects.View);

        dev.MapGet("/profile", async (DeveloperService svc, CancellationToken ct) => Results.Ok(await svc.ProfileAsync(ct))).Needs(P.Company.ProfileView);
        dev.MapPut("/profile", async (UpdateProfileRequest request, DeveloperService svc, CancellationToken ct)
            => Results.Ok(await svc.UpdateProfileAsync(request, ct))).Checks<UpdateProfileRequest>().Needs(P.Company.ProfileEdit);

        MapProjects(dev.MapGroup("/projects"));
        MapUnits(dev.MapGroup("/units"));
        MapImports(dev);
        MapAssets(dev.MapGroup("/assets"));
        MapPosts(dev.MapGroup("/posts"));
        MapOffers(dev.MapGroup("/offers"));
        MapVisibilityGrants(dev.MapGroup("/visibility-grants"));

        dev.MapGet("/vip-partners", async (DeveloperService svc, CancellationToken ct) => Results.Ok(await svc.PartnersAsync(ct))).Needs(P.Visibility.VipPartnersManage);
        dev.MapGet("/vip-partners/search", async (string? name, DeveloperService svc, CancellationToken ct)
            => Results.Ok(await svc.SearchBrokeragesAsync(name, ct))).Needs(P.Visibility.VipPartnersManage);
        dev.MapPost("/vip-partners", async (AddVipPartnerRequest request, DeveloperService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.AddPartnerAsync(request.BrokerageId, ct), http)).Needs(P.Visibility.VipPartnersManage);
        dev.MapDelete("/vip-partners/{id:guid}", async (Guid id, DeveloperService svc, CancellationToken ct) =>
        {
            await svc.RemovePartnerAsync(id, ct);
            return Results.NoContent();
        }).Needs(P.Visibility.VipPartnersManage);

        dev.MapPost("/whatsapp-broadcast/generate", async (WhatsAppRequest request, DeveloperService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.WhatsAppAsync(request, ct), http)).Needs(P.Posts.WhatsappBroadcast);
        return v1;
    }

    private static void MapProjects(RouteGroupBuilder projects)
    {
        projects.MapGet("/", async (InventoryService svc, CancellationToken ct) => Results.Ok(await svc.ProjectsAsync(ct))).Needs(P.Projects.View);
        projects.MapGet("/{id:guid}", async (Guid id, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.ProjectAsync(id, ct), http)).Needs(P.Projects.View);
        projects.MapPost("/", async (SaveProjectRequest request, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.CreateProjectAsync(request, ct), http, created: true)).Checks<SaveProjectRequest>().Needs(P.Projects.Create);
        projects.MapPut("/{id:guid}", async (Guid id, SaveProjectRequest request, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.UpdateProjectAsync(id, request, ct), http)).Checks<SaveProjectRequest>().Needs(P.Projects.Edit);
        projects.MapDelete("/{id:guid}", async (Guid id, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.DeleteProjectAsync(id, ct), http)).Needs(P.Projects.Delete);
        projects.MapPost("/{id:guid}/status", async (Guid id, SetProjectStatusRequest request, InventoryService svc, HttpContext http, CancellationToken ct)
            => Enum.IsDefined(request.Status)
                ? Respond(await svc.SetProjectStatusAsync(id, request.Status, ct), http)
                : Problem(Error.Validation("VALIDATION_FAILED", "Unknown project status."), http)).Needs(P.Projects.Publish);

        // The service checks which of the two visibility permissions the change needs.
        projects.MapPatch("/{id:guid}/visibility", async (Guid id, SetVisibilityRequest request, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.SetProjectVisibilityAsync(id, request, ct), http)).Needs(P.Projects.View);
    }

    private static void MapUnits(RouteGroupBuilder units)
    {
        units.MapGet("/", async ([AsParameters] UnitQuery query, InventoryService svc, CancellationToken ct)
            => Results.Ok(await svc.UnitsAsync(new UnitFilter(query.ProjectId, (UnitStatus?)query.Status, query.Search, query.Page ?? 1, query.PageSize ?? 25), ct))).Needs(P.Units.View);
        units.MapGet("/{id:guid}", async (Guid id, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.UnitAsync(id, ct), http)).Needs(P.Units.View);
        units.MapGet("/{id:guid}/history", async (Guid id, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.UnitHistoryAsync(id, ct), http)).Needs(P.Units.View);
        units.MapPost("/", async (CreateUnitRequest request, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.CreateUnitAsync(request, ct), http, created: true)).Checks<CreateUnitRequest>().Needs(P.Units.Create);
        units.MapPut("/{id:guid}", async (Guid id, UpdateUnitRequest request, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.UpdateUnitAsync(id, request, ct), http)).Checks<UpdateUnitRequest>().Needs(P.Units.Edit);
        units.MapDelete("/{id:guid}", async (Guid id, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.DeleteUnitAsync(id, ct), http)).Needs(P.Units.Delete);
        units.MapPatch("/{id:guid}/price", async (Guid id, SetPriceRequest request, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.SetPriceAsync(id, request, ct), http)).Checks<SetPriceRequest>().Needs(P.Units.PriceEdit);
        units.MapPatch("/{id:guid}/status", async (Guid id, SetUnitStatusRequest request, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.SetUnitStatusAsync(id, request, ct), http)).Checks<SetUnitStatusRequest>().Needs(P.Units.StatusEdit);
        units.MapPatch("/{id:guid}/visibility", async (Guid id, SetVisibilityRequest request, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.SetUnitVisibilityAsync(id, request, ct), http)).Needs(P.Units.View);
        units.MapPost("/bulk-update", async (BulkUpdateUnitsRequest request, InventoryService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.BulkUpdateUnitsAsync(request, ct), http)).Checks<BulkUpdateUnitsRequest>().Needs(P.Units.View);
    }

    private static void MapAssets(RouteGroupBuilder assets)
    {
        assets.MapGet("/", async (CatalogAssetOwnerKind ownerKind, Guid ownerId, CatalogMediaAndContentService svc, CancellationToken ct)
            => Results.Ok(await svc.ListAssetsAsync(ownerKind, ownerId, ct))).Needs(P.Projects.View);
        assets.MapPost("/presign", async (PresignAssetRequest request, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.PresignAssetAsync(request, ct), http)).Needs(P.Projects.Edit);
        assets.MapPost("/", async (AttachAssetRequest request, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.AttachAssetAsync(request, ct), http, created: true)).Needs(P.Projects.Edit);
        assets.MapDelete("/{id:guid}", async (Guid id, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.DeleteAssetAsync(id, ct), http)).Needs(P.Projects.Edit);
    }

    private static void MapPosts(RouteGroupBuilder posts)
    {
        posts.MapGet("/", async (PostStatus? status, Guid? projectId, CatalogMediaAndContentService svc, CancellationToken ct)
            => Results.Ok(await svc.PostsAsync(status, projectId, ct))).Needs(P.Posts.View);
        posts.MapGet("/{id:guid}", async (Guid id, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.PostAsync(id, ct), http)).Needs(P.Posts.View);
        posts.MapPost("/", async (SavePostRequest request, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.CreatePostAsync(request, ct), http, created: true)).Checks<SavePostRequest>().Needs(P.Posts.Create);
        posts.MapPut("/{id:guid}", async (Guid id, SavePostRequest request, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.UpdatePostAsync(id, request, ct), http)).Checks<SavePostRequest>().Needs(P.Posts.Edit);
        posts.MapPost("/{id:guid}/status", async (Guid id, SetPostStatusRequest request, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.SetPostStatusAsync(id, request, ct), http)).Needs(P.Posts.Publish);
        posts.MapPatch("/{id:guid}/visibility", async (Guid id, SetVisibilityRequest request, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.SetPostVisibilityAsync(id, request, ct), http)).Needs(P.Posts.View);
        posts.MapDelete("/{id:guid}", async (Guid id, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.DeletePostAsync(id, ct), http)).Needs(P.Posts.Delete);
    }

    private static void MapOffers(RouteGroupBuilder offers)
    {
        offers.MapGet("/", async (Guid? projectId, Guid? unitId, CatalogMediaAndContentService svc, CancellationToken ct)
            => Results.Ok(await svc.OffersAsync(projectId, unitId, ct))).Needs(P.Units.View);
        offers.MapPost("/", async (SaveOfferRequest request, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.CreateOfferAsync(request, ct), http, created: true)).Checks<SaveOfferRequest>().Needs(P.Units.OffersManage);
        offers.MapPut("/{id:guid}", async (Guid id, SaveOfferRequest request, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.UpdateOfferAsync(id, request, ct), http)).Checks<SaveOfferRequest>().Needs(P.Units.OffersManage);
        offers.MapPost("/{id:guid}/stop", async (Guid id, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.StopOfferAsync(id, ct), http)).Needs(P.Units.OffersManage);
        offers.MapDelete("/{id:guid}", async (Guid id, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.DeleteOfferAsync(id, ct), http)).Needs(P.Units.OffersManage);
    }

    private static void MapVisibilityGrants(RouteGroupBuilder grants)
    {
        grants.MapGet("/", async (VisibilityTargetKind targetKind, Guid targetId, CatalogMediaAndContentService svc, CancellationToken ct)
            => Results.Ok(await svc.GrantsAsync(targetKind, targetId, ct))).Needs(P.Visibility.VipPartnersManage);
        grants.MapPost("/", async (AddVisibilityGrantRequest request, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.AddGrantAsync(request, ct), http, created: true)).Needs(P.Visibility.VipPartnersManage);
        grants.MapDelete("/{id:guid}", async (Guid id, CatalogMediaAndContentService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.RemoveGrantAsync(id, ct), http)).Needs(P.Visibility.VipPartnersManage);
    }

    private static void MapImports(RouteGroupBuilder dev)
    {
        // The CSRF middleware already covers cookie callers, so the form needs no second token.
        dev.MapPost("/projects/{id:guid}/price-sheet-imports", async (Guid id, IFormFile file, ImportService svc, HttpContext http, CancellationToken ct) =>
        {
            using var content = new MemoryStream();
            await file.CopyToAsync(content, ct);
            return Respond(await svc.UploadAsync(id, file.FileName, content.ToArray(), ct), http, created: true);
        }).DisableAntiforgery().WithMetadata(new RequestSizeLimitAttribute(MaxUploadBytes)).Needs(P.Units.ImportAi);

        var imports = dev.MapGroup("/price-sheet-imports/{id:guid}");
        imports.MapGet("/preview", async (Guid id, ImportService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.GetAsync(id, ct), http)).Needs(P.Units.ImportAi);
        imports.MapPut("/mapping", async (Guid id, Dictionary<string, string> mapping, ImportService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.RemapAsync(id, mapping, ct), http)).Needs(P.Units.ImportAi);
        imports.MapPost("/confirm", async (Guid id, ConfirmImportRequest request, ImportService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.ConfirmAsync(id, request.SkipErrors, ct), http)).Needs(P.Units.ImportAi);
        imports.MapDelete("/", async (Guid id, ImportService svc, HttpContext http, CancellationToken ct)
            => Respond(await svc.CancelAsync(id, ct), http)).Needs(P.Units.ImportAi);
    }

    public sealed record UnitQuery(Guid? ProjectId, byte? Status, string? Search, int? Page, int? PageSize);

    private static RouteHandlerBuilder Needs(this RouteHandlerBuilder route, string permission) => route.RequireAuthorization(P.PolicyNameFor(permission));

    private static RouteHandlerBuilder Checks<T>(this RouteHandlerBuilder route) => route.AddEndpointFilter(async (context, next) =>
    {
        var validator = (IValidator<T>)context.HttpContext.RequestServices.GetService(typeof(IValidator<T>))!;
        var result = await validator.ValidateAsync(context.Arguments.OfType<T>().Single(), context.HttpContext.RequestAborted);
        if (result.IsValid)
        {
            return await next(context);
        }

        var errors = result.Errors
            .GroupBy(e => e.PropertyName.TrimStart('.'))
            .ToDictionary(g => g.Key, g => g.Select(e => e.ErrorMessage).Distinct().ToArray());
        return Problem(Error.Validation("VALIDATION_FAILED", "One or more validation errors occurred.", errors), context.HttpContext);
    });

    private static ValueTask<object?> DevelopersOnly(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var tenant = (ITenantContext)context.HttpContext.RequestServices.GetService(typeof(ITenantContext))!;
        return tenant is { TenantId: not null, CompanyType: CompanyType.Developer }
            ? next(context)
            : ValueTask.FromResult<object?>(Problem(CatalogErrors.Forbidden, context.HttpContext));
    }

    private static IResult Respond(Result result, HttpContext http)
        => result.IsSuccess ? Results.NoContent() : Problem(result.Error, http);

    private static IResult Respond<T>(Result<T> result, HttpContext http, bool created = false)
        => result.IsFailure ? Problem(result.Error, http)
            : created ? Results.Created((string?)null, result.Value)
            : Results.Ok(result.Value);

    private static IResult Problem(Error error, HttpContext http)
    {
        var (status, title) = error.Type switch
        {
            ErrorType.Validation => (StatusCodes.Status400BadRequest, "Validation error"),
            ErrorType.NotFound => (StatusCodes.Status404NotFound, "Resource not found"),
            ErrorType.Conflict => (StatusCodes.Status409Conflict, "Conflict"),
            ErrorType.Forbidden => (StatusCodes.Status403Forbidden, "Forbidden"),
            _ => (StatusCodes.Status500InternalServerError, "Server error")
        };
        var problem = new ProblemDetails { Title = title, Status = status, Detail = error.Message, Instance = http.Request.Path };
        problem.Extensions["errorCode"] = error.Code;
        if (error.ValidationErrors is not null)
        {
            problem.Extensions["errors"] = error.ValidationErrors;
        }

        // Program.cs adds the correlation id to every problem response.
        return Results.Problem(problem);
    }
}

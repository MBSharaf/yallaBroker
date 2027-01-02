using Microsoft.AspNetCore.StaticFiles;
using Platform.Api.Middleware;
using Platform.Infrastructure.Email;
using Platform.Modules.Catalog.Application;

namespace Platform.Api.Startup;

/// <summary>
/// Serves the built website from the API's own address, so both share cookies and one link.
/// It does nothing when no website is bundled, as in local development, where Vite serves it.
/// </summary>
internal static class WebAppHosting
{
    private const string IndexFile = "index.html";
    private const string AssetsPath = "/assets";
    private const string AssetCacheControl = "public, max-age=31536000, immutable";
    private const string PageCacheControl = "no-cache";

    /// <summary>Addresses that must answer 404, not the website. A missing file does so already: the page fallback skips file names.</summary>
    private static readonly string[] ServerPrefixes = ["/api", "/hubs", "/health"];

    public static WebApplication UseWebAppFiles(this WebApplication app)
    {
        if (!IsBundled(app))
        {
            return app;
        }

        // Only the public asset files are compressed; API answers stay uncompressed because they carry secrets.
        app.UseWhen(
            context => context.Request.Path.StartsWithSegments(AssetsPath),
            assets => assets.UseResponseCompression());
        app.UseDefaultFiles();
        app.UseStaticFiles(FileOptions(app));
        return app;
    }

    public static WebApplication MapWebAppPages(this WebApplication app)
    {
        if (!IsBundled(app))
        {
            return app;
        }

        foreach (var prefix in ServerPrefixes)
        {
            app.MapFallback($"{prefix}/{{**path}}", () => Results.NotFound()).AllowAnonymous();
        }

        MapSharedPage(app, "/p/{id:guid}", "projects", (listing, id, ct) => listing.ProjectPreviewAsync(id, ct));
        MapSharedPage(app, "/u/{id:guid}", "units", (listing, id, ct) => listing.UnitPreviewAsync(id, ct));
        app.MapFallbackToFile(IndexFile, FileOptions(app)).AllowAnonymous();
        return app;
    }

    /// <summary>
    /// WhatsApp reads the page without running it, so the title, the price and the photo of a shared link must already be in the HTML.
    /// </summary>
    private static void MapSharedPage(WebApplication app, string route, string kind, Func<PublicListing, Guid, CancellationToken, Task<LinkPreview?>> describe)
    {
        var policy = new PageSecurityPolicy(app.Configuration);
        app.MapGet(route, async (Guid id, HttpContext http, PublicListing listing, WebAppLinks links, IWebHostEnvironment host, CancellationToken ct) =>
        {
            var page = await ReadPageAsync(host, ct);
            if (await describe(listing, id, ct) is { } preview)
            {
                page = SharePreview.AddTo(page, preview, links.To($"{http.Request.Path.Value!.TrimStart('/')}"), links.To($"api/v1/public/{kind}/{id}/cover"));
            }

            http.Response.Headers.CacheControl = PageCacheControl;
            http.Response.Headers[SecurityHeadersMiddleware.PermissionsPolicyHeader] = SecurityHeadersMiddleware.PagePermissionsPolicy;
            http.Response.Headers[SecurityHeadersMiddleware.ContentSecurityPolicyHeader] = policy.Value;
            return Results.Content(page, "text/html; charset=utf-8");
        }).AllowAnonymous().ExcludeFromDescription();
    }

    private static async Task<string> ReadPageAsync(IWebHostEnvironment host, CancellationToken ct)
    {
        await using var file = host.WebRootFileProvider.GetFileInfo(IndexFile).CreateReadStream();
        using var reader = new StreamReader(file);
        return await reader.ReadToEndAsync(ct);
    }

    private static bool IsBundled(WebApplication app)
        => app.Environment.WebRootFileProvider.GetFileInfo(IndexFile).Exists;

    private static StaticFileOptions FileOptions(WebApplication app)
    {
        var policy = new PageSecurityPolicy(app.Configuration);
        return new StaticFileOptions { OnPrepareResponse = file => SetHeaders(file, policy) };
    }

    private static void SetHeaders(StaticFileResponseContext file, PageSecurityPolicy policy)
    {
        var headers = file.Context.Response.Headers;
        var isAsset = file.Context.Request.Path.StartsWithSegments(AssetsPath);
        headers.CacheControl = isAsset ? AssetCacheControl : PageCacheControl;
        headers[SecurityHeadersMiddleware.PermissionsPolicyHeader] = SecurityHeadersMiddleware.PagePermissionsPolicy;
        if (!isAsset)
        {
            headers[SecurityHeadersMiddleware.ContentSecurityPolicyHeader] = policy.Value;
        }
    }
}

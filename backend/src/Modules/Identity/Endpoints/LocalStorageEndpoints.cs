using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Identity.Endpoints;

/// <summary>Serves LocalDocumentStorage URLs. Mapped only when that Development provider is active.</summary>
internal static class LocalStorageEndpoints
{
    private const long MaxUploadBytes = 25 * 1024 * 1024;

    /// <summary>Chat recordings and videos too, so a browser plays them instead of saving them.</summary>
    private static string ContentTypeOf(string key) => Path.GetExtension(key) switch
    {
        ".m4a" => "audio/mp4",
        ".mp3" => "audio/mpeg",
        ".ogg" => "audio/ogg",
        ".wav" => "audio/wav",
        ".webm" => "video/webm",
        ".mp4" => "video/mp4",
        _ => VerificationDocumentFiles.ContentTypeOf(key)
    };

    public static void MapLocalStorageEndpoints(this RouteGroupBuilder group)
    {
        if (((IEndpointRouteBuilder)group).ServiceProvider.GetRequiredService<IDocumentStorage>() is not LocalDocumentStorage storage)
        {
            return;
        }

        // The signature in the URL is the authorization, exactly as with S3.
        var local = group.MapGroup("/local-storage").WithTags("Local Storage (Development)").AllowAnonymous();

        local.MapPut("/{**key}", async (string key, long exp, string? sig, HttpRequest request, IDateTimeProvider clock, CancellationToken cancellationToken) =>
        {
            if (!storage.IsValid("PUT", key, exp, sig, clock.UtcNow) || storage.ResolvePath(key) is not { } path)
            {
                return Results.StatusCode(StatusCodes.Status403Forbidden);
            }

            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            await using var file = File.Create(path);
            await request.Body.CopyToAsync(file, cancellationToken);
            return Results.Ok();
        })
        .WithMetadata(new RequestSizeLimitAttribute(MaxUploadBytes))
        .ExcludeFromDescription();

        local.MapGet("/{**key}", (string key, long exp, string? sig, IDateTimeProvider clock) =>
        {
            if (!storage.IsValid("GET", key, exp, sig, clock.UtcNow) || storage.ResolvePath(key) is not { } path)
            {
                return Results.StatusCode(StatusCodes.Status403Forbidden);
            }

            return File.Exists(path)
                // A player asks for parts of a recording (to jump in it, and Safari asks always).
                ? Results.File(path, ContentTypeOf(key), enableRangeProcessing: true)
                : Results.NotFound();
        })
        .ExcludeFromDescription();
    }
}

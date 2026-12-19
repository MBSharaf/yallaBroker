using System.Security.Claims;
using FluentValidation;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Security;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Modules.Identity.Endpoints;

internal static class EndpointHelpers
{
    public static async Task<IResult?> ValidateRequestAsync<T>(
        T request,
        IValidator<T> validator,
        HttpContext httpContext,
        string correlationId,
        CancellationToken cancellationToken)
    {
        var result = await validator.ValidateAsync(request, cancellationToken);
        if (result.IsValid)
        {
            return null;
        }

        var errors = result.Errors
            .GroupBy(e => e.PropertyName)
            .ToDictionary(g => g.Key, g => g.Select(e => e.ErrorMessage).Distinct().ToArray());

        return Error.Validation("VALIDATION_FAILED", "One or more validation errors occurred.", errors)
            .ToIdentityProblemResult(httpContext, correlationId);
    }

    public static IResult ToIdentityProblemResult(this Error error, HttpContext httpContext, string correlationId)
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

    public static string? GetClientIp(HttpContext httpContext)
        => httpContext.Connection.RemoteIpAddress?.ToString();

    public static string GetClientPlatform(HttpContext httpContext)
        => httpContext.Request.Headers[PlatformHeaderNames.ClientPlatform].FirstOrDefault() ?? "web";

    public static string? GetDeviceIdentifier(HttpContext httpContext)
        => httpContext.Request.Headers[PlatformHeaderNames.DeviceId].FirstOrDefault();

    public static Guid? GetSessionDeviceId(ClaimsPrincipal user)
    {
        var raw = user.FindFirstValue(PlatformClaimTypes.SessionId);
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    public static void WriteWebAuthCookies(HttpContext httpContext, AuthTokensPayload tokens, AuthOptions options)
    {
        var secure = options.RequireHttpsCookies && httpContext.Request.IsHttps;

        httpContext.Response.Cookies.Append(PlatformCookieNames.AccessToken, tokens.AccessToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = secure,
            SameSite = SameSiteMode.Lax,
            Expires = new DateTimeOffset(tokens.AccessTokenExpiresAtUtc, TimeSpan.Zero),
            Path = "/"
        });

        httpContext.Response.Cookies.Append(PlatformCookieNames.RefreshToken, tokens.RefreshToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = secure,
            SameSite = SameSiteMode.Lax,
            Expires = new DateTimeOffset(tokens.RefreshTokenExpiresAtUtc, TimeSpan.Zero),
            Path = "/api/v1/auth"
        });

        httpContext.Response.Cookies.Append(PlatformCookieNames.CsrfToken, tokens.CsrfToken, new CookieOptions
        {
            HttpOnly = false,
            Secure = secure,
            SameSite = SameSiteMode.Lax,
            Expires = new DateTimeOffset(tokens.RefreshTokenExpiresAtUtc, TimeSpan.Zero),
            Path = "/"
        });
    }

    public static void ClearWebAuthCookies(HttpContext httpContext, AuthOptions options)
    {
        var secure = options.RequireHttpsCookies && httpContext.Request.IsHttps;
        httpContext.Response.Cookies.Delete(PlatformCookieNames.AccessToken, new CookieOptions { Path = "/", Secure = secure, HttpOnly = true, SameSite = SameSiteMode.Lax });
        httpContext.Response.Cookies.Delete(PlatformCookieNames.RefreshToken, new CookieOptions { Path = "/api/v1/auth", Secure = secure, HttpOnly = true, SameSite = SameSiteMode.Lax });
        httpContext.Response.Cookies.Delete(PlatformCookieNames.CsrfToken, new CookieOptions { Path = "/", Secure = secure, HttpOnly = false, SameSite = SameSiteMode.Lax });
    }
}

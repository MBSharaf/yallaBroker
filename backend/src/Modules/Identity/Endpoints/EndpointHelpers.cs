using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Security;
using Platform.Shared.Security;

namespace Platform.Modules.Identity.Endpoints;

internal static class EndpointHelpers
{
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
        var secure = options.RequireHttpsCookies;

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
        var secure = options.RequireHttpsCookies;
        httpContext.Response.Cookies.Delete(PlatformCookieNames.AccessToken, new CookieOptions { Path = "/", Secure = secure, HttpOnly = true, SameSite = SameSiteMode.Lax });
        httpContext.Response.Cookies.Delete(PlatformCookieNames.RefreshToken, new CookieOptions { Path = "/api/v1/auth", Secure = secure, HttpOnly = true, SameSite = SameSiteMode.Lax });
        httpContext.Response.Cookies.Delete(PlatformCookieNames.CsrfToken, new CookieOptions { Path = "/", Secure = secure, HttpOnly = false, SameSite = SameSiteMode.Lax });
    }
}

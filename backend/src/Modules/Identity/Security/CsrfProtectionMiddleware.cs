using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;

namespace Platform.Modules.Identity.Security;

/// <summary>
/// Enforces Double-Submit CSRF protection for Web Cookie-authenticated state-changing requests.
/// Bearer JWT (Mobile) requests and safe methods (GET/HEAD/OPTIONS) are exempt.
/// </summary>
public sealed class CsrfProtectionMiddleware(RequestDelegate next)
{
    private static readonly HashSet<string> SafeMethods = new(StringComparer.OrdinalIgnoreCase)
    {
        HttpMethods.Get,
        HttpMethods.Head,
        HttpMethods.Options,
        HttpMethods.Trace
    };

    public async Task InvokeAsync(HttpContext context, ITenantContext tenantContext)
    {
        if (SafeMethods.Contains(context.Request.Method))
        {
            await next(context);
            return;
        }

        // Only enforce CSRF when the request is authenticating via Web Cookie (not Bearer header)
        var hasBearer = context.Request.Headers.Authorization.ToString()
            .StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase);
        var hasAuthCookie = context.Request.Cookies.ContainsKey(PlatformCookieNames.AccessToken)
            || context.Request.Cookies.ContainsKey(PlatformCookieNames.RefreshToken);

        // Exempt unauthenticated login / registration / forgot-password endpoints
        var path = context.Request.Path.Value ?? string.Empty;
        var isPublicAuthPost = path.EndsWith("/auth/login", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/auth/mfa/challenge", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/onboarding/companies/register", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/auth/password/forgot", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/auth/password/reset", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/auth/email/verify", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/team/invitations/accept", StringComparison.OrdinalIgnoreCase)
            // Authorized by HMAC-SHA256 agent signature, not browser cookies
            || path.Contains("/webhooks/ai/", StringComparison.OrdinalIgnoreCase)
            || path.Contains("/ai-gateway/", StringComparison.OrdinalIgnoreCase)
            // Authorized by the URL signature, not by the cookie
            || path.StartsWith(LocalDocumentStorage.RoutePrefix, StringComparison.OrdinalIgnoreCase);

        if (!hasBearer && hasAuthCookie && !isPublicAuthPost)
        {
            var cookieToken = context.Request.Cookies[PlatformCookieNames.CsrfToken];
            var headerToken = context.Request.Headers[PlatformHeaderNames.CsrfToken].FirstOrDefault();

            var valid = !string.IsNullOrWhiteSpace(cookieToken)
                && !string.IsNullOrWhiteSpace(headerToken)
                && cookieToken.Length == headerToken.Length
                && CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(cookieToken),
                    Encoding.UTF8.GetBytes(headerToken));

            if (!valid)
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                context.Response.ContentType = "application/problem+json";
                var problem = new ProblemDetails
                {
                    Type = "https://api.platform.local/errors/csrf-token-invalid",
                    Title = "Forbidden",
                    Status = StatusCodes.Status403Forbidden,
                    Detail = "Missing or invalid X-CSRF-TOKEN header for cookie-authenticated request.",
                    Instance = context.Request.Path
                };
                problem.Extensions["errorCode"] = "CSRF_TOKEN_INVALID";
                problem.Extensions["correlationId"] = tenantContext.CorrelationId;

                await context.Response.WriteAsJsonAsync(problem);
                return;
            }
        }

        await next(context);
    }
}

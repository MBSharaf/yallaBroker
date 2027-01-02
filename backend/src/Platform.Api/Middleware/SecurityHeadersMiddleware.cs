namespace Platform.Api.Middleware;

public sealed class SecurityHeadersMiddleware(RequestDelegate next)
{
    public const string PermissionsPolicyHeader = "Permissions-Policy";

    /// <summary>The website records voice messages in the chat; API answers need no device at all.</summary>
    public const string PagePermissionsPolicy = "geolocation=(), camera=(), microphone=(self)";

    public const string ContentSecurityPolicyHeader = "Content-Security-Policy";

    private const string ApiPermissionsPolicy = "geolocation=(), camera=(), microphone=()";

    public async Task InvokeAsync(HttpContext context)
    {
        context.Response.OnStarting(() =>
        {
            var headers = context.Response.Headers;
            headers["X-Content-Type-Options"] = "nosniff";
            headers["X-Frame-Options"] = "DENY";
            headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
            headers.TryAdd(PermissionsPolicyHeader, ApiPermissionsPolicy);
            return Task.CompletedTask;
        });

        await next(context);
    }
}

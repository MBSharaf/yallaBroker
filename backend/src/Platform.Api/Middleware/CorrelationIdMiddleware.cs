using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Serilog.Context;

namespace Platform.Api.Middleware;

public sealed class CorrelationIdMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, TenantContext tenantContext)
    {
        var incoming = context.Request.Headers[PlatformHeaderNames.CorrelationId].FirstOrDefault();
        var correlationId = !string.IsNullOrWhiteSpace(incoming) && incoming.Length <= 100
            ? incoming.Trim()
            : Guid.CreateVersion7().ToString();

        tenantContext.SetCorrelationId(correlationId);
        context.TraceIdentifier = correlationId;
        context.Response.OnStarting(() =>
        {
            context.Response.Headers[PlatformHeaderNames.CorrelationId] = correlationId;
            return Task.CompletedTask;
        });

        using (LogContext.PushProperty("CorrelationId", correlationId))
        {
            await next(context);
        }
    }
}

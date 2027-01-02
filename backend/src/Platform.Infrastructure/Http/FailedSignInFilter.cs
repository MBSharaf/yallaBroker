using System.Globalization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Platform.Shared.Security;

namespace Platform.Infrastructure.Http;

public static class FailedSignInFilter
{
    /// <summary>Stops an address that keeps sending wrong passwords, codes or invitations. Goes together with <see cref="RateLimitPolicies.SignIn"/>.</summary>
    public static RouteHandlerBuilder StopGuessing(this RouteHandlerBuilder endpoint)
        => endpoint.AddEndpointFilter(async (context, next) =>
        {
            var http = context.HttpContext;
            var finish = http.RequestServices.GetRequiredService<FailedSignIns>()
                .Begin(http.Connection.RemoteIpAddress?.ToString() ?? "unknown", out var wait);
            if (finish is null)
            {
                http.Response.Headers.RetryAfter = ((int)Math.Ceiling(wait.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
                return Results.Problem(statusCode: StatusCodes.Status429TooManyRequests, title: "Too many requests");
            }

            // An exception leaves the try counted.
            var result = await next(context);
            finish((result as IStatusCodeHttpResult)?.StatusCode is not (StatusCodes.Status400BadRequest or StatusCodes.Status401Unauthorized or StatusCodes.Status404NotFound));
            return result;
        })
        .RequireRateLimiting(RateLimitPolicies.SignIn);
}

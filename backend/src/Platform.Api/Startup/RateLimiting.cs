using System.Globalization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;

namespace Platform.Api.Startup;

internal static class RateLimiting
{
    private static readonly TimeSpan Window = TimeSpan.FromMinutes(1);

    /// <summary>Each signed-in user, or each address before sign-in, has its own allowance.</summary>
    public static IServiceCollection AddPlatformRateLimiting(this IServiceCollection services, IConfiguration configuration)
    {
        var defaultLimit = configuration.GetValue("RateLimiting:DefaultPerMinute", 300);
        var credentialsLimit = configuration.GetValue("RateLimiting:CredentialsPerMinute", 20);
        var aiAgentLimit = configuration.GetValue("RateLimiting:AiAgentPerMinute", 3000);
        var signInLimit = configuration.GetValue("RateLimiting:SignInPerMinute", 300);
        services.AddSingleton<ProvenAiAgents>();
        services.AddSingleton(new FailedSignIns(credentialsLimit, TimeProvider.System));

        return services.AddRateLimiter(options =>
        {
            options.AddPolicy(RateLimitPolicies.Default, context =>
                Limit(context.RequestServices.GetRequiredService<ITenantContext>().UserId?.ToString() ?? ClientAddress(context), defaultLimit));
            options.AddPolicy(RateLimitPolicies.Credentials, context => Limit(ClientAddress(context), credentialsLimit));
            options.AddPolicy(RateLimitPolicies.SignIn, context => Limit($"sign-in:{ClientAddress(context)}", signInLimit));
            options.AddPolicy(RateLimitPolicies.AiAgents, context =>
            {
                var agentKey = context.Request.Headers[WebhookSigning.KeyHeader].FirstOrDefault()?.Trim();
                var proven = context.RequestServices.GetRequiredService<ProvenAiAgents>();
                if (agentKey is not null && proven.Contains(agentKey))
                {
                    return Limit($"ai:{agentKey}", aiAgentLimit);
                }

                // The endpoints refuse a wrong signature, so an answer without an error proves the key.
                context.Response.OnCompleted(() =>
                {
                    if (!string.IsNullOrEmpty(agentKey) && context.Response.StatusCode is >= 200 and < 300)
                    {
                        proven.Add(agentKey);
                    }

                    return Task.CompletedTask;
                });
                // After a restart every agent proves its key again, all from one address.
                return Limit($"ai-address:{ClientAddress(context)}", aiAgentLimit);
            });
            options.OnRejected = WriteProblemAsync;
        });
    }

    private static string ClientAddress(HttpContext context) => context.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    private static RateLimitPartition<string> Limit(string key, int permits)
        => RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions { PermitLimit = permits, Window = Window });

    private static async ValueTask WriteProblemAsync(OnRejectedContext rejected, CancellationToken cancellationToken)
    {
        var context = rejected.HttpContext;
        if (rejected.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
        {
            context.Response.Headers.RetryAfter = ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
        }

        context.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        await context.RequestServices.GetRequiredService<IProblemDetailsService>().WriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            ProblemDetails = new ProblemDetails { Status = StatusCodes.Status429TooManyRequests, Title = "Too many requests" }
        });
    }
}

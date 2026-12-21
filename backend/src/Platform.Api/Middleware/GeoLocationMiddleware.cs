using Microsoft.Extensions.Options;
using Platform.Infrastructure.Pricing.GeoIp;
using Platform.Shared.Pricing;
using Platform.Shared.Security;
using Serilog.Context;

namespace Platform.Api.Middleware;

/// <summary>
/// Resolves the caller's geographic country code once per request into the scoped IUserLocationContext.
/// Priority:
/// 1. Trusted CDN header (CF-IPCountry first).
/// 2. Optional X-Test-Country header strictly in Development environment.
/// 3. Geo-IP lookup from the real forwarded client IP (cached per IP).
/// 4. Fallback to DEFAULT.
/// </summary>
public sealed class GeoLocationMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(
        HttpContext context,
        UserLocationContext locationContext,
        IGeoIpResolver geoIpResolver,
        IOptions<GeoIpOptions> optionsAccessor,
        IHostEnvironment environment)
    {
        var clientIp = context.Connection.RemoteIpAddress?.ToString();
        var options = optionsAccessor.Value;

        if (!TryResolveFromCdnHeaders(context.Request.Headers, options.CdnCountryHeaders, clientIp, locationContext)
            && !TryResolveFromDevelopmentOverride(context.Request.Headers, environment, clientIp, locationContext))
        {
            var resolved = !string.IsNullOrWhiteSpace(clientIp)
                ? await geoIpResolver.ResolveCountryCodeAsync(clientIp, context.RequestAborted)
                : null;

            if (resolved is not null)
            {
                locationContext.SetLocation(resolved, LocationDetectionSource.GeoIpLookup, clientIp);
            }
            else
            {
                locationContext.ResetToDefault(clientIp);
            }
        }

        using (LogContext.PushProperty("GeoCountry", locationContext.CountryCode))
        {
            await next(context);
        }
    }

    private static bool TryResolveFromCdnHeaders(
        IHeaderDictionary headers,
        string[] configuredHeaders,
        string? clientIp,
        UserLocationContext locationContext)
    {
        foreach (var headerName in configuredHeaders)
        {
            if (string.IsNullOrWhiteSpace(headerName) || !headers.TryGetValue(headerName, out var values))
            {
                continue;
            }

            var normalized = CountryCodeNormalizer.TryNormalize(values.FirstOrDefault());
            if (normalized is not null)
            {
                locationContext.SetLocation(normalized, LocationDetectionSource.CdnHeader, clientIp);
                return true;
            }
        }

        return false;
    }

    private static bool TryResolveFromDevelopmentOverride(
        IHeaderDictionary headers,
        IHostEnvironment environment,
        string? clientIp,
        UserLocationContext locationContext)
    {
        if (!environment.IsDevelopment() || !headers.TryGetValue(PlatformHeaderNames.TestCountry, out var values))
        {
            return false;
        }

        var normalized = CountryCodeNormalizer.TryNormalize(values.FirstOrDefault(), allowDefault: true);
        if (normalized is null)
        {
            return false;
        }

        locationContext.SetLocation(normalized, LocationDetectionSource.DevelopmentOverride, clientIp);
        return true;
    }
}

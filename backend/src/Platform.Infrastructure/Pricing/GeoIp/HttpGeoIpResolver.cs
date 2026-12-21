using System.Net;
using System.Net.Sockets;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Platform.Shared.Pricing;

namespace Platform.Infrastructure.Pricing.GeoIp;

public sealed class HttpGeoIpResolver(
    IHttpClientFactory httpClientFactory,
    IMemoryCache memoryCache,
    IOptions<GeoIpOptions> optionsAccessor,
    ILogger<HttpGeoIpResolver> logger) : IGeoIpResolver
{
    public const string HttpClientName = "GeoIpLookup";
    private const string CacheKeyPrefix = "geoip:ip:";
    private const string MissSentinel = "__MISS__";

    public async Task<string?> ResolveCountryCodeAsync(string ipAddress, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(ipAddress) || !IPAddress.TryParse(ipAddress.Trim(), out var parsedIp))
        {
            return null;
        }

        if (parsedIp.IsIPv4MappedToIPv6)
        {
            parsedIp = parsedIp.MapToIPv4();
        }

        if (IsPrivateOrNonRoutable(parsedIp))
        {
            return null;
        }

        var normalizedIp = parsedIp.ToString();
        var cacheKey = $"{CacheKeyPrefix}{normalizedIp}";
        if (memoryCache.TryGetValue(cacheKey, out string? cached))
        {
            return cached == MissSentinel ? null : cached;
        }

        var options = optionsAccessor.Value;
        if (!options.EnableExternalLookup || string.IsNullOrWhiteSpace(options.LookupUrlTemplate))
        {
            return null;
        }

        var countryCode = await QueryExternalGeoIpAsync(normalizedIp, options, cancellationToken);
        var duration = countryCode is not null
            ? TimeSpan.FromMinutes(Math.Max(1, options.IpCacheMinutes))
            : TimeSpan.FromMinutes(Math.Max(1, options.NegativeCacheMinutes));

        memoryCache.Set(
            cacheKey,
            countryCode ?? MissSentinel,
            new MemoryCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = duration,
                SlidingExpiration = TimeSpan.FromMinutes(Math.Min(60, Math.Max(1, options.IpCacheMinutes / 2)))
            });

        return countryCode;
    }

    private async Task<string?> QueryExternalGeoIpAsync(
        string normalizedIp,
        GeoIpOptions options,
        CancellationToken cancellationToken)
    {
        try
        {
            var client = httpClientFactory.CreateClient(HttpClientName);
            var url = options.LookupUrlTemplate.Replace("{ip}", Uri.EscapeDataString(normalizedIp), StringComparison.Ordinal);

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(TimeSpan.FromMilliseconds(Math.Clamp(options.LookupTimeoutMs, 200, 10_000)));

            using var response = await client.GetAsync(url, timeoutCts.Token);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("Geo-IP lookup returned HTTP {StatusCode}; falling back to DEFAULT pricing.", (int)response.StatusCode);
                return null;
            }

            var payload = (await response.Content.ReadAsStringAsync(timeoutCts.Token)).Trim();
            return ParseCountryFromPayload(payload);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning("Geo-IP lookup timed out after {TimeoutMs}ms; falling back to DEFAULT pricing.", options.LookupTimeoutMs);
            return null;
        }
        catch (HttpRequestException ex)
        {
            logger.LogWarning(ex, "Geo-IP lookup failed due to network error; falling back to DEFAULT pricing.");
            return null;
        }
        catch (JsonException ex)
        {
            logger.LogWarning(ex, "Geo-IP lookup returned unreadable JSON; falling back to DEFAULT pricing.");
            return null;
        }
    }

    internal static string? ParseCountryFromPayload(string payload)
    {
        if (string.IsNullOrWhiteSpace(payload))
        {
            return null;
        }

        if (!payload.StartsWith('{'))
        {
            return CountryCodeNormalizer.TryNormalize(payload);
        }

        using var doc = JsonDocument.Parse(payload);
        if (doc.RootElement.ValueKind != JsonValueKind.Object)
        {
            return null;
        }

        foreach (var propertyName in new[] { "country", "countryCode", "country_code" })
        {
            if (doc.RootElement.TryGetProperty(propertyName, out var prop) && prop.ValueKind == JsonValueKind.String)
            {
                var normalized = CountryCodeNormalizer.TryNormalize(prop.GetString());
                if (normalized is not null)
                {
                    return normalized;
                }
            }
        }

        return null;
    }

    internal static bool IsPrivateOrNonRoutable(IPAddress ip)
    {
        if (IPAddress.IsLoopback(ip) || ip.Equals(IPAddress.Any) || ip.Equals(IPAddress.IPv6Any))
        {
            return true;
        }

        if (ip.AddressFamily == AddressFamily.InterNetwork)
        {
            var bytes = ip.GetAddressBytes();
            return bytes[0] == 10
                || bytes[0] == 127
                || (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31)
                || (bytes[0] == 192 && bytes[1] == 168)
                || (bytes[0] == 169 && bytes[1] == 254)
                || (bytes[0] == 100 && bytes[1] >= 64 && bytes[1] <= 127);
        }

        if (ip.AddressFamily == AddressFamily.InterNetworkV6)
        {
            var bytes = ip.GetAddressBytes();
            return ip.IsIPv6LinkLocal
                || ip.IsIPv6SiteLocal
                || ip.IsIPv6Multicast
                || (bytes[0] & 0xFE) == 0xFC; // Unique local fc00::/7
        }

        return false;
    }
}

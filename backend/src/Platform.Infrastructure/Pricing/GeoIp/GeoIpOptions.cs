using Platform.Shared.Security;

namespace Platform.Infrastructure.Pricing.GeoIp;

public sealed class GeoIpOptions
{
    public const string SectionName = "GeoIp";

    /// <summary>Ordered list of CDN headers checked first (CF-IPCountry takes top priority).</summary>
    public string[] CdnCountryHeaders { get; init; } =
    [
        PlatformHeaderNames.CloudflareCountry,
        "CloudFront-Viewer-Country",
        "X-Vercel-IP-Country",
        "X-Country-Code"
    ];

    /// <summary>Enables external Geo-IP HTTP lookup when CDN headers are absent.</summary>
    public bool EnableExternalLookup { get; init; }

    /// <summary>
    /// URL template containing "{ip}" placeholder (e.g. "https://api.country.is/{ip}").
    /// Supports both plain 2-letter ISO body and JSON with country/countryCode/country_code.
    /// </summary>
    public string LookupUrlTemplate { get; init; } = "https://api.country.is/{ip}";

    /// <summary>Short fail-fast timeout so an external Geo-IP outage never degrades API latency.</summary>
    public int LookupTimeoutMs { get; init; } = 1500;

    /// <summary>How long resolved public IP -> country mappings stay cached.</summary>
    public int IpCacheMinutes { get; init; } = 360;

    /// <summary>Shorter negative cache duration for unresolved/failed IP lookups.</summary>
    public int NegativeCacheMinutes { get; init; } = 15;

    /// <summary>How long regional pricing catalog responses stay cached per country.</summary>
    public int PricingCatalogCacheMinutes { get; init; } = 30;
}

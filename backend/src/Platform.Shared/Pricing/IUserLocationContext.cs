namespace Platform.Shared.Pricing;

public enum LocationDetectionSource : byte
{
    DefaultFallback = 0,
    CdnHeader = 1,
    DevelopmentOverride = 2,
    GeoIpLookup = 3
}

public interface IUserLocationContext
{
    string CountryCode { get; }
    LocationDetectionSource Source { get; }
    string? ClientIp { get; }
}

public sealed class UserLocationContext : IUserLocationContext
{
    public string CountryCode { get; private set; } = PricingConstants.DefaultCountryCode;
    public LocationDetectionSource Source { get; private set; } = LocationDetectionSource.DefaultFallback;
    public string? ClientIp { get; private set; }

    public void SetLocation(string countryCode, LocationDetectionSource source, string? clientIp = null)
    {
        CountryCode = CountryCodeNormalizer.NormalizeOrDefault(countryCode);
        Source = CountryCode == PricingConstants.DefaultCountryCode
            ? LocationDetectionSource.DefaultFallback
            : source;
        ClientIp = string.IsNullOrWhiteSpace(clientIp) ? null : clientIp.Trim();
    }

    public void ResetToDefault(string? clientIp = null)
    {
        CountryCode = PricingConstants.DefaultCountryCode;
        Source = LocationDetectionSource.DefaultFallback;
        ClientIp = string.IsNullOrWhiteSpace(clientIp) ? null : clientIp.Trim();
    }
}

namespace Platform.Shared.Pricing;

public static class PricingConstants
{
    public const string DefaultCountryCode = "DEFAULT";
    public const string DefaultCurrency = "USD";
    public const int CountryCodeMaxLength = 10;
    public const int CurrencyMaxLength = 3;
    public const int PlanCodeMaxLength = 40;
    public const int MaxAdminPageSize = 100;
}

public static class PricingSources
{
    public const string GeoIp = "GeoIp";
    public const string FallbackDefault = "FallbackDefault";
    public const string RegisteredCompanyCountry = "RegisteredCompanyCountry";
    public const string VerifiedCompanyAndPaymentCountry = "VerifiedCompanyAndPaymentCountry";
}

public static class CountryCodeNormalizer
{
    private static readonly HashSet<string> UnknownCdnSentinels = new(StringComparer.OrdinalIgnoreCase)
    {
        "XX", "T1", "ZZ", "A1", "A2", "O1"
    };

    /// <summary>
    /// Normalizes a 2-letter ISO-3166-1 alpha-2 country code (or "DEFAULT").
    /// Returns null if the raw value is missing, malformed, or a CDN unknown sentinel (e.g. "XX", "T1").
    /// </summary>
    public static string? TryNormalize(string? raw, bool allowDefault = false)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var trimmed = raw.Trim().ToUpperInvariant();
        if (allowDefault && trimmed == PricingConstants.DefaultCountryCode)
        {
            return PricingConstants.DefaultCountryCode;
        }

        if (trimmed.Length != 2 || !char.IsAsciiLetter(trimmed[0]) || !char.IsAsciiLetter(trimmed[1]))
        {
            return null;
        }

        return UnknownCdnSentinels.Contains(trimmed) ? null : trimmed;
    }

    public static string NormalizeOrDefault(string? raw)
        => TryNormalize(raw, allowDefault: true) ?? PricingConstants.DefaultCountryCode;
}

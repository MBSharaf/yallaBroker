using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Platform.Modules.Billing.Application;

public sealed class PaymobRegionSettings
{
    public string ApiBaseUrl { get; set; } = "https://accept.paymob.com";
    public string SecretKey { get; set; } = string.Empty;
    public string PublicKey { get; set; } = string.Empty;
    public string HmacSecret { get; set; } = string.Empty;
    public int[] PaymentMethodIntegrationIds { get; set; } = [];
}

public sealed class PaymobOptions
{
    public const string SectionName = "Billing:Paymob";

    /// <summary>On in Development; elsewhere only with PAYMOB_USE_SANDBOX=true. Production refuses to start with it on.</summary>
    public bool UseSandbox { get; set; }
    /// <summary>Random per process unless PAYMOB_SANDBOX_HMAC_SECRET is set.</summary>
    public string SandboxHmacSecret { get; set; } = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
    public string CheckoutRedirectBaseUrl { get; set; } = "http://localhost:5173";
    public Dictionary<string, PaymobRegionSettings> Regions { get; set; } = new(StringComparer.OrdinalIgnoreCase);

    public PaymobRegionSettings GetRegionSettings(string regionCode)
        => Regions.TryGetValue(regionCode, out var cfg) ? cfg : new PaymobRegionSettings();

    public string ResolveHmacSecret(string regionCode)
    {
        var region = GetRegionSettings(regionCode);
        if (!string.IsNullOrWhiteSpace(region.HmacSecret))
        {
            return region.HmacSecret;
        }

        return UseSandbox ? SandboxHmacSecret : string.Empty;
    }
}

/// <summary>
/// Strict Paymob Unified Checkout HMAC-SHA512 signature generator &amp; constant-time verifier.
/// Follows Paymob's official 20-field alphabetical concatenation specification.
/// </summary>
public static class PaymobHmacVerifier
{
    public static string BuildConcatenatedPayload(JsonElement obj)
    {
        var sb = new StringBuilder(256);
        sb.Append(ReadScalar(obj, "amount_cents"));
        sb.Append(ReadScalar(obj, "created_at"));
        sb.Append(ReadScalar(obj, "currency"));
        sb.Append(ReadScalar(obj, "error_occured"));
        sb.Append(ReadScalar(obj, "has_parent_transaction"));
        sb.Append(ReadScalar(obj, "id"));
        sb.Append(ReadScalar(obj, "integration_id"));
        sb.Append(ReadScalar(obj, "is_3d_secure"));
        sb.Append(ReadScalar(obj, "is_auth"));
        sb.Append(ReadScalar(obj, "is_capture"));
        sb.Append(ReadScalar(obj, "is_refunded"));
        sb.Append(ReadScalar(obj, "is_standalone_payment"));
        sb.Append(ReadScalar(obj, "is_voided"));
        sb.Append(ReadNestedScalar(obj, "order", "id"));
        sb.Append(ReadScalar(obj, "owner"));
        sb.Append(ReadScalar(obj, "pending"));
        sb.Append(ReadNestedScalar(obj, "source_data", "pan"));
        sb.Append(ReadNestedScalar(obj, "source_data", "sub_type"));
        sb.Append(ReadNestedScalar(obj, "source_data", "type"));
        sb.Append(ReadScalar(obj, "success"));
        return sb.ToString();
    }

    public static string ComputeHmacSha512Hex(string hmacSecret, string concatenatedPayload)
    {
        var keyBytes = Encoding.UTF8.GetBytes(hmacSecret);
        var dataBytes = Encoding.UTF8.GetBytes(concatenatedPayload);
        var hash = HMACSHA512.HashData(keyBytes, dataBytes);
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    public static bool VerifyConstantTime(string hmacSecret, JsonElement transactionObject, string? providedHmac)
    {
        if (string.IsNullOrWhiteSpace(hmacSecret) || string.IsNullOrWhiteSpace(providedHmac))
        {
            return false;
        }

        var expectedHex = ComputeHmacSha512Hex(hmacSecret, BuildConcatenatedPayload(transactionObject));
        var expectedBytes = Encoding.UTF8.GetBytes(expectedHex);
        var actualBytes = Encoding.UTF8.GetBytes(providedHmac.Trim().ToLowerInvariant());

        return expectedBytes.Length == actualBytes.Length
            && CryptographicOperations.FixedTimeEquals(expectedBytes, actualBytes);
    }

    private static string ReadScalar(JsonElement parent, string propertyName)
        => parent.TryGetProperty(propertyName, out var prop) ? FormatJsonScalar(prop) : string.Empty;

    private static string ReadNestedScalar(JsonElement parent, string objectName, string propertyName)
        => parent.TryGetProperty(objectName, out var child)
            && child.ValueKind == JsonValueKind.Object
            && child.TryGetProperty(propertyName, out var prop)
            ? FormatJsonScalar(prop)
            : string.Empty;

    private static string FormatJsonScalar(JsonElement element) => element.ValueKind switch
    {
        JsonValueKind.True => "true",
        JsonValueKind.False => "false",
        JsonValueKind.String => element.GetString() ?? string.Empty,
        JsonValueKind.Number => element.GetRawText(),
        JsonValueKind.Null or JsonValueKind.Undefined => string.Empty,
        _ => element.GetRawText()
    };
}

using System.Security.Cryptography;
using System.Text;

namespace Platform.Shared.Security;

/// <summary>
/// The one signature between the platform and the AI team, in both directions:
/// v1=&lt;lower hex HMAC-SHA256(secret, "{unix seconds}.{body}")&gt;, valid for five minutes.
/// </summary>
public static class WebhookSigning
{
    public const string KeyHeader = "X-Platform-Agent-Key";
    public const string TimestampHeader = "X-Platform-Timestamp";
    public const string SignatureHeader = "X-Platform-Signature";
    public const string IdempotencyHeader = "X-Idempotency-Key";
    public const int MaxSkewSeconds = 300;
    public const string VersionPrefix = "v1=";

    public static long Seconds(DateTime utcNow) => new DateTimeOffset(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc)).ToUnixTimeSeconds();

    public static string Sign(string secret, long timestamp, string body)
        => VersionPrefix + Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes($"{timestamp}.{body}")));

    public static bool IsValid(string secret, string? timestamp, string? signature, string body, DateTime utcNow)
        => long.TryParse(timestamp?.Trim(), out var seconds)
            && Math.Abs(Seconds(utcNow) - seconds) <= MaxSkewSeconds
            && signature is not null
            && CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(signature.Trim().ToLowerInvariant()), Encoding.UTF8.GetBytes(Sign(secret, seconds, body)));
}

using System.Security.Cryptography;
using System.Text;

namespace Platform.Modules.Chat.Application;

public static class ChatWebhookHeaders
{
    public const string AgentKey = "X-Platform-Agent-Key";
    public const string Timestamp = "X-Platform-Timestamp";
    public const string Signature = "X-Platform-Signature";
    public const string EventId = "X-Event-Id";
    public const string IdempotencyKey = "X-Idempotency-Key";
    public const string CorrelationId = "X-Correlation-Id";
}

public enum SignatureVerificationError : byte
{
    None = 0,
    MissingHeaders = 1,
    InvalidTimestamp = 2,
    TimestampExpired = 3,
    InvalidSignature = 4
}

public sealed record SignatureVerificationResult(bool IsValid, SignatureVerificationError Error, string? Detail = null);

public interface IWebhookSignatureService
{
    (string AgentKeyId, string RawSecret) GenerateCredentials();
    string ComputeSignature(string rawSecret, long timestampUnixSeconds, string canonicalBody);
    SignatureVerificationResult VerifySignature(
        string rawSecret,
        string? timestampHeader,
        string? signatureHeader,
        string canonicalBody,
        DateTime utcNow);
}

/// <summary>
/// Implements DOC-10 HMAC-SHA256 Zero-Trust Webhook authentication:
/// - Signature format: v1=&lt;lower-hex-hmac-sha256(secret, "{timestamp}.{canonicalBody}")&gt;
/// - Anti-replay window: ±300 seconds (5 minutes)
/// - Constant-time byte comparison via CryptographicOperations.FixedTimeEquals
/// </summary>
public sealed class WebhookSignatureService : IWebhookSignatureService
{
    public const int MaxReplaySkewSeconds = 300;
    private const string VersionPrefix = "v1=";

    public (string AgentKeyId, string RawSecret) GenerateCredentials()
    {
        var keyBytes = RandomNumberGenerator.GetBytes(16);
        var secretBytes = RandomNumberGenerator.GetBytes(32);
        var agentKeyId = $"agt_dev_{Convert.ToHexStringLower(keyBytes)}";
        var rawSecret = Convert.ToHexStringLower(secretBytes);
        return (agentKeyId, rawSecret);
    }

    public string ComputeSignature(string rawSecret, long timestampUnixSeconds, string canonicalBody)
    {
        var signingInput = $"{timestampUnixSeconds}.{canonicalBody}";
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(rawSecret));
        var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes(signingInput));
        return $"{VersionPrefix}{Convert.ToHexStringLower(hash)}";
    }

    public SignatureVerificationResult VerifySignature(
        string rawSecret,
        string? timestampHeader,
        string? signatureHeader,
        string canonicalBody,
        DateTime utcNow)
    {
        if (string.IsNullOrWhiteSpace(timestampHeader) || string.IsNullOrWhiteSpace(signatureHeader))
        {
            return new SignatureVerificationResult(false, SignatureVerificationError.MissingHeaders, "Missing timestamp or signature header.");
        }

        if (!long.TryParse(timestampHeader.Trim(), out var ts))
        {
            return new SignatureVerificationResult(false, SignatureVerificationError.InvalidTimestamp, "Timestamp header must be Unix epoch seconds.");
        }

        var nowEpoch = new DateTimeOffset(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc)).ToUnixTimeSeconds();
        if (Math.Abs(nowEpoch - ts) > MaxReplaySkewSeconds)
        {
            return new SignatureVerificationResult(false, SignatureVerificationError.TimestampExpired, "Webhook timestamp is outside the allowed ±300 second window.");
        }

        var provided = signatureHeader.Trim();
        if (!provided.StartsWith(VersionPrefix, StringComparison.OrdinalIgnoreCase))
        {
            return new SignatureVerificationResult(false, SignatureVerificationError.InvalidSignature, "Signature must use the v1= prefix.");
        }

        var expected = ComputeSignature(rawSecret, ts, canonicalBody);
        var providedBytes = Encoding.UTF8.GetBytes(provided.ToLowerInvariant());
        var expectedBytes = Encoding.UTF8.GetBytes(expected);

        if (providedBytes.Length != expectedBytes.Length || !CryptographicOperations.FixedTimeEquals(providedBytes, expectedBytes))
        {
            return new SignatureVerificationResult(false, SignatureVerificationError.InvalidSignature, "Invalid HMAC-SHA256 webhook signature.");
        }

        return new SignatureVerificationResult(true, SignatureVerificationError.None);
    }
}

using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;

namespace Platform.Modules.Identity.Security;

public sealed record PresignedUrlResult(
    string StorageKey,
    string Url,
    string Method,
    DateTime ExpiresAtUtc,
    IReadOnlyDictionary<string, string> RequiredHeaders);

public interface IPresignedStorageService
{
    PresignedUrlResult CreateVerificationUploadUrl(
        Guid companyId,
        string documentCode,
        string fileName,
        string contentType,
        DateTime utcNow);

    PresignedUrlResult CreateVerificationDownloadUrl(
        string storageKey,
        DateTime utcNow);

    bool VerifySignature(string method, string storageKey, long expiresUnix, string signature);
}

/// <summary>
/// Generates strictly tenant-scoped private object keys (tenants/{companyId}/verification/...)
/// and short-lived HMAC-SHA256 signed URLs compatible with MinIO / S3 / R2.
/// </summary>
public sealed class PresignedStorageService(IOptions<AuthOptions> options) : IPresignedStorageService
{
    private static readonly Dictionary<string, string> MimeToExtension = new(StringComparer.OrdinalIgnoreCase)
    {
        ["application/pdf"] = ".pdf",
        ["image/jpeg"] = ".jpg",
        ["image/png"] = ".png",
        ["image/webp"] = ".webp"
    };

    private readonly AuthOptions _options = options.Value;

    public PresignedUrlResult CreateVerificationUploadUrl(
        Guid companyId,
        string documentCode,
        string fileName,
        string contentType,
        DateTime utcNow)
    {
        var normalizedMime = contentType.Trim().ToLowerInvariant();
        if (!MimeToExtension.TryGetValue(normalizedMime, out var extension))
        {
            throw new InvalidOperationException($"Unsupported verification document content type '{contentType}'.");
        }

        var safeCode = new string(documentCode.Trim().ToUpperInvariant().Where(c => char.IsAsciiLetterOrDigit(c) || c == '_').ToArray());
        var docToken = Guid.CreateVersion7().ToString("N");
        var storageKey = $"tenants/{companyId:N}/verification/{safeCode}_{docToken}{extension}";
        var expiresAt = utcNow.AddMinutes(_options.PresignedUrlMinutes);
        var expUnix = new DateTimeOffset(DateTime.SpecifyKind(expiresAt, DateTimeKind.Utc)).ToUnixTimeSeconds();
        var signature = ComputeSignature("PUT", storageKey, expUnix);

        var baseUrl = _options.StorageEndpoint.TrimEnd('/');
        var url = $"{baseUrl}/{_options.StorageBucket}/{storageKey}?exp={expUnix}&sig={signature}";

        return new PresignedUrlResult(
            storageKey,
            url,
            "PUT",
            expiresAt,
            new Dictionary<string, string>
            {
                ["Content-Type"] = normalizedMime,
                ["x-amz-meta-original-filename"] = Path.GetFileName(fileName)
            });
    }

    public PresignedUrlResult CreateVerificationDownloadUrl(string storageKey, DateTime utcNow)
    {
        var expiresAt = utcNow.AddMinutes(_options.PresignedUrlMinutes);
        var expUnix = new DateTimeOffset(DateTime.SpecifyKind(expiresAt, DateTimeKind.Utc)).ToUnixTimeSeconds();
        var signature = ComputeSignature("GET", storageKey, expUnix);

        var baseUrl = _options.StorageEndpoint.TrimEnd('/');
        var url = $"{baseUrl}/{_options.StorageBucket}/{storageKey}?exp={expUnix}&sig={signature}";

        return new PresignedUrlResult(
            storageKey,
            url,
            "GET",
            expiresAt,
            new Dictionary<string, string>());
    }

    public bool VerifySignature(string method, string storageKey, long expiresUnix, string signature)
    {
        var expected = ComputeSignature(method, storageKey, expiresUnix);
        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(expected),
            Encoding.UTF8.GetBytes(signature ?? string.Empty));
    }

    private string ComputeSignature(string method, string storageKey, long expUnix)
    {
        var secret = string.IsNullOrWhiteSpace(_options.StorageSigningKey)
            ? _options.SigningKey
            : _options.StorageSigningKey;

        var payload = $"{method.ToUpperInvariant()}\n{_options.StorageBucket}/{storageKey}\n{expUnix}";
        var hash = HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(payload));
        return Convert.ToHexStringLower(hash);
    }
}

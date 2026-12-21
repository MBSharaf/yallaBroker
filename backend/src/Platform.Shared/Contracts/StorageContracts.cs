using System.Net;

namespace Platform.Shared.Contracts;

public sealed record ObjectPresignedUrl(
    string StorageKey,
    string Url,
    string Method,
    DateTime ExpiresAtUtc,
    IReadOnlyDictionary<string, string> RequiredHeaders);

public sealed record StoredFileInfo(long SizeBytes, byte[] Head);

/// <summary>
/// Cross-module S3-compatible object storage contract (RustFS / MinIO / Cloudflare R2 / AWS S3 / Local Dev).
/// Every module keeps its files under tenants/{tenantId:N}/{module}/...
/// </summary>
public interface IObjectStorage
{
    ObjectPresignedUrl CreateObjectUploadUrl(string storageKey, string contentType, DateTime utcNow);
    ObjectPresignedUrl CreateObjectDownloadUrl(string storageKey, DateTime utcNow);
    Task<StoredFileInfo?> InspectObjectAsync(string storageKey, CancellationToken cancellationToken = default);
    Task DeleteObjectAsync(string storageKey, CancellationToken cancellationToken = default);
    Task EnsureBucketExistsAsync(CancellationToken cancellationToken = default);
}

public static class AllowedFileRules
{
    public const int HeadLength = 12;
    public const long MaxMediaBytes = 15 * 1024 * 1024; // 15 MB for high-res images & brochures

    private static readonly Dictionary<string, string> MimeToExtension = new(StringComparer.OrdinalIgnoreCase)
    {
        ["application/pdf"] = ".pdf",
        ["image/jpeg"] = ".jpg",
        ["image/png"] = ".png",
        ["image/webp"] = ".webp"
    };

    private static readonly HashSet<string> ImageTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/png",
        "image/webp"
    };

    public static bool IsSupportedMediaOrDocument(string contentType) => MimeToExtension.ContainsKey(contentType.Trim());
    public static bool IsSupportedImage(string contentType) => ImageTypes.Contains(contentType.Trim());

    public static string TenantPrefix(Guid tenantId, string area) => $"tenants/{tenantId:N}/{area}/";

    public static string NewTenantKey(Guid tenantId, string area, string tag, string contentType)
    {
        var extension = MimeToExtension[contentType.Trim()];
        var safeTag = string.Concat(tag.Trim().ToLowerInvariant().Where(c => char.IsAsciiLetterOrDigit(c) || c is '_' or '-'));
        if (safeTag.Length == 0)
        {
            safeTag = "file";
        }

        return $"{TenantPrefix(tenantId, area)}{safeTag}_{Guid.CreateVersion7():N}{extension}";
    }

    public static bool MatchesMagicBytes(ReadOnlySpan<byte> head, string contentType) => contentType.Trim().ToLowerInvariant() switch
    {
        "application/pdf" => head.StartsWith("%PDF-"u8),
        "image/jpeg" => head.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF]),
        "image/png" => head.StartsWith((ReadOnlySpan<byte>)[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
        "image/webp" => head.Length >= 12 && head.StartsWith("RIFF"u8) && head[8..12].SequenceEqual("WEBP"u8),
        _ => false
    };

    public static bool IsNotFoundStatus(HttpStatusCode code) => code == HttpStatusCode.NotFound;
}

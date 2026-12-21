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

/// <summary>
/// Strict content-type, size, and magic-byte rules for extensible Chat attachments
/// (Images, Audio/Voice Recordings, Documents, and Video).
/// </summary>
public static class ChatAttachmentRules
{
    public const int HeadLength = 16;
    public const long MaxImageOrDocBytes = 15 * 1024 * 1024;  // 15 MB
    public const long MaxAudioBytes = 10 * 1024 * 1024;       // 10 MB
    public const long MaxVideoBytes = 25 * 1024 * 1024;       // 25 MB

    public enum AttachmentKind : byte
    {
        Image = 2,
        Audio = 3,
        VoiceNote = 4,
        Document = 5,
        Video = 6
    }

    private sealed record AllowedChatMime(string Extension, AttachmentKind Kind, long MaxBytes);

    private static readonly Dictionary<string, AllowedChatMime> Allowed = new(StringComparer.OrdinalIgnoreCase)
    {
        ["image/jpeg"] = new(".jpg", AttachmentKind.Image, MaxImageOrDocBytes),
        ["image/png"] = new(".png", AttachmentKind.Image, MaxImageOrDocBytes),
        ["image/webp"] = new(".webp", AttachmentKind.Image, MaxImageOrDocBytes),
        ["audio/mp4"] = new(".m4a", AttachmentKind.Audio, MaxAudioBytes),
        ["audio/x-m4a"] = new(".m4a", AttachmentKind.Audio, MaxAudioBytes),
        ["audio/mpeg"] = new(".mp3", AttachmentKind.Audio, MaxAudioBytes),
        ["audio/ogg"] = new(".ogg", AttachmentKind.Audio, MaxAudioBytes),
        ["audio/wav"] = new(".wav", AttachmentKind.Audio, MaxAudioBytes),
        ["audio/webm"] = new(".webm", AttachmentKind.Audio, MaxAudioBytes),
        ["application/pdf"] = new(".pdf", AttachmentKind.Document, MaxImageOrDocBytes),
        ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"] = new(".docx", AttachmentKind.Document, MaxImageOrDocBytes),
        ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] = new(".xlsx", AttachmentKind.Document, MaxImageOrDocBytes),
        ["video/mp4"] = new(".mp4", AttachmentKind.Video, MaxVideoBytes),
        ["video/webm"] = new(".webm", AttachmentKind.Video, MaxVideoBytes)
    };

    public static bool IsSupported(string contentType) => Allowed.ContainsKey(contentType.Trim());

    public static long MaxBytesFor(string contentType)
        => Allowed.TryGetValue(contentType.Trim(), out var rule) ? rule.MaxBytes : 0;

    public static AttachmentKind ResolveKind(string contentType, bool isVoiceNote)
    {
        var rule = Allowed[contentType.Trim()];
        return isVoiceNote && rule.Kind == AttachmentKind.Audio ? AttachmentKind.VoiceNote : rule.Kind;
    }

    public static string NewChatStorageKey(Guid developerTenantId, Guid conversationId, string contentType)
    {
        var rule = Allowed[contentType.Trim()];
        return $"tenants/{developerTenantId:N}/chat/{conversationId:N}/att_{Guid.CreateVersion7():N}{rule.Extension}";
    }

    public static bool MatchesMagicBytes(ReadOnlySpan<byte> head, string contentType) => contentType.Trim().ToLowerInvariant() switch
    {
        "application/pdf" => head.StartsWith("%PDF-"u8),
        "image/jpeg" => head.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF]),
        "image/png" => head.StartsWith((ReadOnlySpan<byte>)[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
        "image/webp" => head.Length >= 12 && head.StartsWith("RIFF"u8) && head[8..12].SequenceEqual("WEBP"u8),
        "audio/wav" => head.Length >= 12 && head.StartsWith("RIFF"u8) && head[8..12].SequenceEqual("WAVE"u8),
        "audio/ogg" => head.StartsWith("OggS"u8),
        "audio/mpeg" => head.StartsWith("ID3"u8) || (head.Length >= 2 && head[0] == 0xFF && (head[1] & 0xE0) == 0xE0),
        "audio/mp4" or "audio/x-m4a" or "video/mp4" => head.Length >= 8 && head[4..8].SequenceEqual("ftyp"u8),
        "audio/webm" or "video/webm" => head.StartsWith((ReadOnlySpan<byte>)[0x1A, 0x45, 0xDF, 0xA3]),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            or "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" => head.StartsWith((ReadOnlySpan<byte>)[0x50, 0x4B, 0x03, 0x04]),
        _ => false
    };
}

/// <summary>
/// Strict content-type, size, and magic-byte rules for Knowledge Center official files
/// (Brochures, Price Lists, Payment Plans, Sales Guidelines, Marketing Materials).
/// </summary>
public static class KnowledgeFileRules
{
    public const int HeadLength = 16;
    public const long MaxDocumentBytes = 25 * 1024 * 1024; // 25 MB for high-resolution brochures & price lists

    private static readonly Dictionary<string, string> Allowed = new(StringComparer.OrdinalIgnoreCase)
    {
        ["application/pdf"] = ".pdf",
        ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"] = ".docx",
        ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] = ".xlsx",
        ["text/csv"] = ".csv",
        ["text/plain"] = ".txt",
        ["image/jpeg"] = ".jpg",
        ["image/png"] = ".png",
        ["image/webp"] = ".webp"
    };

    public static bool IsSupported(string contentType) => Allowed.ContainsKey(contentType.Trim());

    public static string NewKnowledgeStorageKey(Guid developerTenantId, Guid documentId, int versionNumber, string contentType)
    {
        var ext = Allowed[contentType.Trim()];
        return $"tenants/{developerTenantId:N}/knowledge/{documentId:N}/v{versionNumber}_{Guid.CreateVersion7():N}{ext}";
    }

    public static bool MatchesMagicBytes(ReadOnlySpan<byte> head, string contentType) => contentType.Trim().ToLowerInvariant() switch
    {
        "application/pdf" => head.StartsWith("%PDF-"u8),
        "image/jpeg" => head.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF]),
        "image/png" => head.StartsWith((ReadOnlySpan<byte>)[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
        "image/webp" => head.Length >= 12 && head.StartsWith("RIFF"u8) && head[8..12].SequenceEqual("WEBP"u8),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            or "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" => head.StartsWith((ReadOnlySpan<byte>)[0x50, 0x4B, 0x03, 0x04]),
        "text/csv" or "text/plain" => head.Length > 0 && !head.Contains((byte)0x00),
        _ => false
    };
}

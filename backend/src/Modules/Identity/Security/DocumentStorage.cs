using System.Security.Cryptography;
using System.Text;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Amazon.S3.Util;
using Microsoft.Extensions.Options;
using Platform.Shared.Contracts;

namespace Platform.Modules.Identity.Security;

public sealed record PresignedUrlResult(
    string StorageKey,
    string Url,
    string Method,
    DateTime ExpiresAtUtc,
    IReadOnlyDictionary<string, string> RequiredHeaders);

/// <summary>What was really stored: the size and the first bytes, for checking the true file type.</summary>
public sealed record StoredObjectInfo(long SizeBytes, byte[] Head);

public interface IDocumentStorage : IObjectStorage
{
    PresignedUrlResult CreateUploadUrl(string storageKey, string contentType, DateTime utcNow);
    PresignedUrlResult CreateDownloadUrl(string storageKey, DateTime utcNow);

    /// <returns>Null when nothing was uploaded under this key.</returns>
    Task<StoredObjectInfo?> InspectAsync(string storageKey, CancellationToken cancellationToken = default);
}

/// <summary>Naming and content rules for verification documents, shared by every storage provider.</summary>
public static class VerificationDocumentFiles
{
    public const int HeadLength = 12;

    private static readonly Dictionary<string, string> MimeToExtension = new(StringComparer.OrdinalIgnoreCase)
    {
        ["application/pdf"] = ".pdf",
        ["image/jpeg"] = ".jpg",
        ["image/png"] = ".png",
        ["image/webp"] = ".webp"
    };

    public static bool IsSupported(string contentType) => MimeToExtension.ContainsKey(contentType.Trim());

    public static string CompanyPrefix(Guid companyId) => $"tenants/{companyId:N}/verification/";

    public static string NewStorageKey(Guid companyId, string documentCode, string contentType)
    {
        var extension = MimeToExtension[contentType.Trim()];
        var safeCode = string.Concat(documentCode.Trim().ToUpperInvariant().Where(c => char.IsAsciiLetterOrDigit(c) || c == '_'));
        return $"{CompanyPrefix(companyId)}{safeCode}_{Guid.CreateVersion7():N}{extension}";
    }

    public static string ContentTypeOf(string storageKey)
        => MimeToExtension.FirstOrDefault(pair => storageKey.EndsWith(pair.Value, StringComparison.Ordinal)).Key
            ?? "application/octet-stream";

    /// <summary>Compares magic bytes, so a renamed executable cannot pass as a PDF or an image.</summary>
    public static bool MatchesContentType(ReadOnlySpan<byte> head, string contentType) => contentType.Trim().ToLowerInvariant() switch
    {
        "application/pdf" => head.StartsWith("%PDF-"u8),
        "image/jpeg" => head.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF]),
        "image/png" => head.StartsWith((ReadOnlySpan<byte>)[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
        "image/webp" => head.Length >= 12 && head.StartsWith("RIFF"u8) && head[8..12].SequenceEqual("WEBP"u8),
        _ => false
    };
}

/// <summary>S3-compatible storage: MinIO, Cloudflare R2 or AWS S3. URLs carry a standard SigV4 signature.</summary>
public sealed class S3DocumentStorage : IDocumentStorage, IDisposable
{
    private readonly AuthOptions _options;
    private readonly AmazonS3Client _client;

    public S3DocumentStorage(IOptions<AuthOptions> options)
    {
        _options = options.Value;
        _client = new AmazonS3Client(
            new BasicAWSCredentials(_options.StorageAccessKey, _options.StorageSecretKey),
            new AmazonS3Config
            {
                ServiceURL = _options.StorageEndpoint,
                ForcePathStyle = true,
                AuthenticationRegion = _options.StorageRegion
            });
    }

    public PresignedUrlResult CreateUploadUrl(string storageKey, string contentType, DateTime utcNow)
    {
        var normalized = contentType.Trim().ToLowerInvariant();
        return Presign(storageKey, HttpVerb.PUT, utcNow, normalized, new Dictionary<string, string> { ["Content-Type"] = normalized });
    }

    public PresignedUrlResult CreateDownloadUrl(string storageKey, DateTime utcNow)
        => Presign(storageKey, HttpVerb.GET, utcNow, null, new Dictionary<string, string>());

    public ObjectPresignedUrl CreateObjectUploadUrl(string storageKey, string contentType, DateTime utcNow)
    {
        var r = CreateUploadUrl(storageKey, contentType, utcNow);
        return new ObjectPresignedUrl(r.StorageKey, r.Url, r.Method, r.ExpiresAtUtc, r.RequiredHeaders);
    }

    public ObjectPresignedUrl CreateObjectDownloadUrl(string storageKey, DateTime utcNow)
    {
        var r = CreateDownloadUrl(storageKey, utcNow);
        return new ObjectPresignedUrl(r.StorageKey, r.Url, r.Method, r.ExpiresAtUtc, r.RequiredHeaders);
    }

    public async Task<StoredFileInfo?> InspectObjectAsync(string storageKey, CancellationToken cancellationToken = default)
        => await InspectAsync(storageKey, cancellationToken) is { } info ? new StoredFileInfo(info.SizeBytes, info.Head) : null;

    public async Task DeleteObjectAsync(string storageKey, CancellationToken cancellationToken = default)
    {
        try
        {
            await _client.DeleteObjectAsync(_options.StorageBucket, storageKey, cancellationToken);
        }
        catch (AmazonS3Exception ex) when (ex.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            // Already absent.
        }
    }

    public async Task EnsureBucketExistsAsync(CancellationToken cancellationToken = default)
    {
        if (!await AmazonS3Util.DoesS3BucketExistV2Async(_client, _options.StorageBucket))
        {
            await _client.PutBucketAsync(new PutBucketRequest { BucketName = _options.StorageBucket }, cancellationToken);
        }
    }

    public async Task<StoredObjectInfo?> InspectAsync(string storageKey, CancellationToken cancellationToken = default)
    {
        try
        {
            var metadata = await _client.GetObjectMetadataAsync(_options.StorageBucket, storageKey, cancellationToken);
            if (metadata.ContentLength == 0)
            {
                return new StoredObjectInfo(0, []);
            }

            using var response = await _client.GetObjectAsync(
                new GetObjectRequest
                {
                    BucketName = _options.StorageBucket,
                    Key = storageKey,
                    ByteRange = new ByteRange(0, VerificationDocumentFiles.HeadLength - 1)
                },
                cancellationToken);
            return new StoredObjectInfo(metadata.ContentLength, await ReadHeadAsync(response.ResponseStream, cancellationToken));
        }
        catch (AmazonS3Exception ex) when (ex.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return null;
        }
    }

    public void Dispose() => _client.Dispose();

    private PresignedUrlResult Presign(string storageKey, HttpVerb verb, DateTime utcNow, string? contentType, Dictionary<string, string> headers)
    {
        var expiresAt = utcNow.AddMinutes(_options.PresignedUrlMinutes);
        var url = _client.GetPreSignedURL(new GetPreSignedUrlRequest
        {
            BucketName = _options.StorageBucket,
            Key = storageKey,
            Verb = verb,
            Expires = expiresAt,
            ContentType = contentType,
            Protocol = _options.StorageEndpoint.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ? Protocol.HTTPS : Protocol.HTTP
        });
        return new PresignedUrlResult(storageKey, url, verb.ToString(), expiresAt, headers);
    }

    internal static async Task<byte[]> ReadHeadAsync(Stream stream, CancellationToken cancellationToken)
    {
        var buffer = new byte[VerificationDocumentFiles.HeadLength];
        var read = await stream.ReadAtLeastAsync(buffer, buffer.Length, throwOnEndOfStream: false, cancellationToken);
        return buffer[..read];
    }
}

/// <summary>
/// Development storage on disk, so uploads work without Docker. The API itself serves the
/// signed URLs (see LocalStorageEndpoints). They are relative to the API origin.
/// </summary>
public sealed class LocalDocumentStorage(IOptions<AuthOptions> options) : IDocumentStorage
{
    public const string RoutePrefix = "/api/v1/local-storage/";

    private readonly AuthOptions _options = options.Value;

    public PresignedUrlResult CreateUploadUrl(string storageKey, string contentType, DateTime utcNow)
        => Presign("PUT", storageKey, utcNow, new Dictionary<string, string> { ["Content-Type"] = contentType.Trim().ToLowerInvariant() });

    public PresignedUrlResult CreateDownloadUrl(string storageKey, DateTime utcNow)
        => Presign("GET", storageKey, utcNow, new Dictionary<string, string>());

    public ObjectPresignedUrl CreateObjectUploadUrl(string storageKey, string contentType, DateTime utcNow)
    {
        var r = CreateUploadUrl(storageKey, contentType, utcNow);
        return new ObjectPresignedUrl(r.StorageKey, r.Url, r.Method, r.ExpiresAtUtc, r.RequiredHeaders);
    }

    public ObjectPresignedUrl CreateObjectDownloadUrl(string storageKey, DateTime utcNow)
    {
        var r = CreateDownloadUrl(storageKey, utcNow);
        return new ObjectPresignedUrl(r.StorageKey, r.Url, r.Method, r.ExpiresAtUtc, r.RequiredHeaders);
    }

    public async Task<StoredFileInfo?> InspectObjectAsync(string storageKey, CancellationToken cancellationToken = default)
        => await InspectAsync(storageKey, cancellationToken) is { } info ? new StoredFileInfo(info.SizeBytes, info.Head) : null;

    public Task DeleteObjectAsync(string storageKey, CancellationToken cancellationToken = default)
    {
        if (ResolvePath(storageKey) is { } path && File.Exists(path))
        {
            File.Delete(path);
        }

        return Task.CompletedTask;
    }

    public Task EnsureBucketExistsAsync(CancellationToken cancellationToken = default)
    {
        Directory.CreateDirectory(Path.GetFullPath(_options.LocalStorageFolder));
        return Task.CompletedTask;
    }

    public async Task<StoredObjectInfo?> InspectAsync(string storageKey, CancellationToken cancellationToken = default)
    {
        var path = ResolvePath(storageKey);
        if (path is null || !File.Exists(path))
        {
            return null;
        }

        await using var stream = File.OpenRead(path);
        return new StoredObjectInfo(stream.Length, await S3DocumentStorage.ReadHeadAsync(stream, cancellationToken));
    }

    public bool IsValid(string method, string storageKey, long expiresUnix, string? signature, DateTime utcNow)
    {
        var expected = ComputeSignature(method, storageKey, expiresUnix);
        return new DateTimeOffset(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc)).ToUnixTimeSeconds() <= expiresUnix
            && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(signature ?? string.Empty));
    }

    /// <returns>Null when the key would leave the storage folder.</returns>
    public string? ResolvePath(string storageKey)
    {
        var root = Path.GetFullPath(_options.LocalStorageFolder);
        var path = Path.GetFullPath(Path.Combine(root, storageKey));
        return path.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal) ? path : null;
    }

    private PresignedUrlResult Presign(string method, string storageKey, DateTime utcNow, Dictionary<string, string> headers)
    {
        var expiresAt = utcNow.AddMinutes(_options.PresignedUrlMinutes);
        var expiresUnix = new DateTimeOffset(DateTime.SpecifyKind(expiresAt, DateTimeKind.Utc)).ToUnixTimeSeconds();
        var url = $"{RoutePrefix}{storageKey}?exp={expiresUnix}&sig={ComputeSignature(method, storageKey, expiresUnix)}";
        return new PresignedUrlResult(storageKey, url, method, expiresAt, headers);
    }

    private string ComputeSignature(string method, string storageKey, long expiresUnix)
        => Convert.ToHexStringLower(HMACSHA256.HashData(
            Encoding.UTF8.GetBytes(_options.SigningKey),
            Encoding.UTF8.GetBytes($"{method.ToUpperInvariant()}\n{storageKey}\n{expiresUnix}")));
}

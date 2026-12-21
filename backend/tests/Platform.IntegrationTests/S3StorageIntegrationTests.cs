using System.Net;
using System.Net.Http.Headers;
using Microsoft.Extensions.Options;
using Platform.Modules.Identity.Security;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>
/// Real S3-compatible Object Storage verification against Docker RustFS / MinIO (http://localhost:9000).
/// Proves SigV4 presigned PUT/GET, Magic Bytes inspection, and deletion work against a live S3 server.
/// </summary>
[Trait("Category", "RequiresS3Docker")]
public sealed class S3StorageIntegrationTests
{
    [Fact]
    public async Task S3DocumentStorage_ShouldUploadInspectDownloadAndDeleteRealPdf()
    {
        var endpoint = Environment.GetEnvironmentVariable("STORAGE_ENDPOINT") ?? "http://localhost:9000";
        var accessKey = Environment.GetEnvironmentVariable("STORAGE_ACCESS_KEY")
            ?? Environment.GetEnvironmentVariable("MINIO_ROOT_USER")
            ?? "minioadmin";
        var secretKey = Environment.GetEnvironmentVariable("STORAGE_SECRET_KEY")
            ?? Environment.GetEnvironmentVariable("MINIO_ROOT_PASSWORD")
            ?? "ChangeMe_MinioPass!2026";
        var bucket = Environment.GetEnvironmentVariable("STORAGE_BUCKET") ?? "real-estate-private";

        using var storage = new S3DocumentStorage(Options.Create(new AuthOptions
        {
            StorageEndpoint = endpoint,
            StorageBucket = bucket,
            StorageAccessKey = accessKey,
            StorageSecretKey = secretKey,
            StorageRegion = "us-east-1",
            PresignedUrlMinutes = 5
        }));

        await storage.EnsureBucketExistsAsync();

        var key = AllowedFileRules.NewTenantKey(Guid.CreateVersion7(), "verification", "GOEIC_TEST", "application/pdf");
        var upload = storage.CreateObjectUploadUrl(key, "application/pdf", DateTime.UtcNow);

        using var http = new HttpClient();
        using var putContent = new ByteArrayContent(DocumentUploads.Pdf);
        putContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        var putResponse = await http.PutAsync(upload.Url, putContent);
        putResponse.StatusCode.ShouldBe(HttpStatusCode.OK);

        var inspected = await storage.InspectObjectAsync(key);
        inspected.ShouldNotBeNull();
        inspected.SizeBytes.ShouldBe(DocumentUploads.Pdf.Length);
        AllowedFileRules.MatchesMagicBytes(inspected.Head, "application/pdf").ShouldBeTrue();

        var download = storage.CreateObjectDownloadUrl(key, DateTime.UtcNow);
        var bytes = await http.GetByteArrayAsync(download.Url);
        bytes.ShouldBe(DocumentUploads.Pdf);

        await storage.DeleteObjectAsync(key);
        (await storage.InspectObjectAsync(key)).ShouldBeNull();
    }
}

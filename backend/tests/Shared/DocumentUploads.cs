using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Platform.Modules.Identity.Application;
using Shouldly;

namespace Platform.TestSupport;

public static class DocumentUploads
{
    public static readonly byte[] Pdf = "%PDF-1.7 test document"u8.ToArray();

    /// <summary>Asks for a signed URL and uploads to it, as the web and mobile apps do.</summary>
    public static async Task<PresignDocumentResponse> PresignAndUploadAsync(
        this HttpClient client, Guid companyId, string documentCode, byte[]? content = null)
    {
        var bytes = content ?? Pdf;
        var response = await client.PostAsJsonAsync(
            $"/api/v1/onboarding/companies/{companyId}/documents/presign",
            new PresignDocumentRequest(documentCode, $"{documentCode}.pdf", "application/pdf", bytes.Length));
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var presigned = (await response.Content.ReadFromJsonAsync<PresignDocumentResponse>())!;

        using var body = new ByteArrayContent(bytes);
        body.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        (await client.PutAsync(presigned.UploadUrl, body)).StatusCode.ShouldBe(HttpStatusCode.OK);
        return presigned;
    }

    public static Task<HttpResponseMessage> AttachAsync(this HttpClient client, Guid companyId, PresignDocumentResponse presigned)
        => client.PostAsJsonAsync(
            $"/api/v1/onboarding/companies/{companyId}/documents",
            new AttachDocumentRequest(presigned.DocumentCode, $"{presigned.DocumentCode}.pdf", presigned.StorageKey, "application/pdf", Pdf.Length, null));
}

using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Infrastructure.Http;
using Platform.Modules.Knowledge.Application;
using Platform.Modules.Knowledge.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Knowledge.Endpoints;

/// <summary>
/// Thin Minimal API endpoints for Phase 15:
///   - Developer Knowledge Center management (CRUD, Versioning, Presigned S3 uploads, AI Source toggle)
///   - Dual-VIP Authorized Knowledge Library browsing &amp; short-lived downloads (Developer + Brokerage)
///   - Zero-Trust HMAC-SHA256 AI Knowledge Gateway (/api/v1/ai-gateway/knowledge)
///   - Live Enterprise Reports &amp; Safe Audited CSV Export (/api/v1/reports/*)
/// </summary>
public static class KnowledgeEndpoints
{
    private const string AgentKeyHeader = "X-Platform-Agent-Key";
    private const string TimestampHeader = "X-Platform-Timestamp";
    private const string SignatureHeader = "X-Platform-Signature";

    public static RouteGroupBuilder MapKnowledgeModuleEndpoints(this RouteGroupBuilder v1Group)
    {
        var knw = v1Group.MapGroup("/knowledge")
            .WithTags("Knowledge Center")
            .RequireAuthorization();

        // ===== Developer Knowledge Management =====
        var dev = knw.MapGroup("/developer/documents");

        dev.MapGet("/", async (
            KnowledgeCategory? category,
            KnowledgeVisibilityMode? visibilityMode,
            KnowledgeDocumentStatus? status,
            Guid? projectId,
            bool? aiSourceOnly,
            string? search,
            int? page,
            int? pageSize,
            IKnowledgeCenterService svc,
            HttpContext http,
            CancellationToken ct) =>
        {
            var filter = new KnowledgeDocumentFilter(
                category, visibilityMode, status, null, projectId, aiSourceOnly, search, page ?? 1, pageSize ?? 25);
            return (await svc.ListDeveloperDocumentsAsync(filter, ct)).ToHttpResult(http);
        }).RequireAuthorization(P.PolicyNameFor(P.Knowledge.View));

        dev.MapGet("/{documentId:guid}", async (
            Guid documentId,
            IKnowledgeCenterService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.GetDeveloperDocumentAsync(documentId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Knowledge.View));

        dev.MapPost("/", async (
            CreateKnowledgeDocumentRequest request,
            IKnowledgeCenterService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.CreateDocumentAsync(request, ct)).ToHttpResult(http, created: true))
            .ValidateRequest<CreateKnowledgeDocumentRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Knowledge.Create));

        dev.MapPut("/{documentId:guid}", async (
            Guid documentId,
            UpdateKnowledgeDocumentRequest request,
            IKnowledgeCenterService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.UpdateDocumentAsync(documentId, request, ct)).ToHttpResult(http))
            .ValidateRequest<UpdateKnowledgeDocumentRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Knowledge.Edit));

        dev.MapPatch("/{documentId:guid}/ai-source", async (
            Guid documentId,
            ToggleAiSourceRequest request,
            IKnowledgeCenterService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.ToggleAiSourceAsync(documentId, request.IsAiSourceEnabled, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Knowledge.AiSourcesManage));

        dev.MapPatch("/{documentId:guid}/status", async (
            Guid documentId,
            SetKnowledgeStatusRequest request,
            IKnowledgeCenterService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.SetStatusAsync(documentId, request.Status, ct)).ToHttpResult(http))
            .ValidateRequest<SetKnowledgeStatusRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Knowledge.Edit));

        dev.MapDelete("/{documentId:guid}", async (
            Guid documentId,
            IKnowledgeCenterService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.DeleteDocumentAsync(documentId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Knowledge.Delete));

        dev.MapPost("/{documentId:guid}/versions/prepare", async (
            Guid documentId,
            PrepareKnowledgeVersionUploadRequest request,
            IKnowledgeCenterService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.PrepareVersionUploadAsync(documentId, request, ct)).ToHttpResult(http))
            .ValidateRequest<PrepareKnowledgeVersionUploadRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Knowledge.Edit));

        dev.MapPost("/{documentId:guid}/versions/{versionId:guid}/confirm", async (
            Guid documentId,
            Guid versionId,
            IKnowledgeCenterService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.ConfirmVersionUploadAsync(documentId, versionId, ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Knowledge.Edit));

        dev.MapPost("/{documentId:guid}/versions/text", async (
            Guid documentId,
            CreateKnowledgeTextRevisionRequest request,
            IKnowledgeCenterService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.CreateTextRevisionAsync(documentId, request, ct)).ToHttpResult(http))
            .ValidateRequest<CreateKnowledgeTextRevisionRequest>()
            .RequireAuthorization(P.PolicyNameFor(P.Knowledge.Edit));

        // ===== Shared Authorized Library (Developer & Brokerage — Dual-VIP enforced) =====
        knw.MapGet("/library", async (
            KnowledgeCategory? category,
            Guid? developerId,
            Guid? projectId,
            string? search,
            int? page,
            int? pageSize,
            IKnowledgeCenterService svc,
            IPermissionEvaluator permissions,
            ITenantContext tenant,
            HttpContext http,
            CancellationToken ct) =>
        {
            var required = tenant.CompanyType == CompanyType.Developer ? P.Knowledge.View : P.Marketplace.View;
            if (!await HasPermissionAsync(permissions, tenant, required, ct))
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.").ToProblemResult(http);
            }

            var filter = new KnowledgeDocumentFilter(
                category, null, null, developerId, projectId, null, search, page ?? 1, pageSize ?? 25);
            return (await svc.ListLibraryAsync(filter, ct)).ToHttpResult(http);
        });

        knw.MapGet("/library/{documentId:guid}", async (
            Guid documentId,
            IKnowledgeCenterService svc,
            IPermissionEvaluator permissions,
            ITenantContext tenant,
            HttpContext http,
            CancellationToken ct) =>
        {
            var required = tenant.CompanyType == CompanyType.Developer ? P.Knowledge.View : P.Marketplace.View;
            if (!await HasPermissionAsync(permissions, tenant, required, ct))
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.").ToProblemResult(http);
            }

            return (await svc.GetLibraryDocumentAsync(documentId, ct)).ToHttpResult(http);
        });

        knw.MapGet("/library/{documentId:guid}/download", async (
            Guid documentId,
            int? versionNumber,
            IKnowledgeCenterService svc,
            IPermissionEvaluator permissions,
            ITenantContext tenant,
            HttpContext http,
            CancellationToken ct) =>
        {
            var required = tenant.CompanyType == CompanyType.Developer ? P.Knowledge.View : P.Marketplace.View;
            if (!await HasPermissionAsync(permissions, tenant, required, ct))
            {
                return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.").ToProblemResult(http);
            }

            return (await svc.GetAuthorizedDownloadUrlAsync(documentId, versionNumber, ct)).ToHttpResult(http);
        });

        // ===== ZERO-TRUST AUTHORIZED AI KNOWLEDGE GATEWAY (HMAC-SHA256 Authenticated, NO JWT/Cookie) =====
        var aiGateway = v1Group.MapGroup("/ai-gateway/knowledge")
            .WithTags("Authorized AI Gateway")
            .AllowAnonymous();

        aiGateway.MapGet("/", async (
            Guid? conversationId,
            Guid? projectId,
            KnowledgeCategory? category,
            string? search,
            int? pageSize,
            IAiKnowledgeGatewayService gateway,
            HttpContext http,
            CancellationToken ct) =>
        {
            var canonical = $"GET.{http.Request.Path}{http.Request.QueryString}";
            var query = new AiKnowledgeQuery(conversationId, projectId, category, search, pageSize ?? 20);
            var res = await gateway.QueryAuthorizedKnowledgeSignedAsync(
                http.Request.Headers[AgentKeyHeader].FirstOrDefault(),
                http.Request.Headers[TimestampHeader].FirstOrDefault(),
                http.Request.Headers[SignatureHeader].FirstOrDefault(),
                canonical,
                query,
                ct);
            return res.ToHttpResult(http);
        });

        aiGateway.MapGet("/{documentId:guid}", async (
            Guid documentId,
            Guid? conversationId,
            IAiKnowledgeGatewayService gateway,
            HttpContext http,
            CancellationToken ct) =>
        {
            var canonical = $"GET.{http.Request.Path}{http.Request.QueryString}";
            var res = await gateway.GetAuthorizedDocumentSignedAsync(
                http.Request.Headers[AgentKeyHeader].FirstOrDefault(),
                http.Request.Headers[TimestampHeader].FirstOrDefault(),
                http.Request.Headers[SignatureHeader].FirstOrDefault(),
                canonical,
                documentId,
                conversationId,
                ct);
            return res.ToHttpResult(http);
        });

        // ===== Enterprise Reports & Safe Audited CSV Export (FR-28) =====
        var reports = v1Group.MapGroup("/reports")
            .WithTags("Enterprise Reports")
            .RequireAuthorization();

        reports.MapGet("/developer", async (
            DateTime? fromUtc,
            DateTime? toUtc,
            IEnterpriseReportsService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.GetDeveloperReportAsync(new ReportDateRangeFilter(fromUtc, toUtc), ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Reports.View));

        reports.MapGet("/brokerage", async (
            DateTime? fromUtc,
            DateTime? toUtc,
            IEnterpriseReportsService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.GetBrokerageReportAsync(new ReportDateRangeFilter(fromUtc, toUtc), ct)).ToHttpResult(http))
            .RequireAuthorization(P.PolicyNameFor(P.Reports.View));

        reports.MapGet("/export", async (
            DateTime? fromUtc,
            DateTime? toUtc,
            IEnterpriseReportsService svc,
            HttpContext http,
            CancellationToken ct) =>
        {
            var res = await svc.ExportCsvReportAsync(new ReportDateRangeFilter(fromUtc, toUtc), ct);
            if (res.IsFailure)
            {
                return res.Error.ToProblemResult(http);
            }

            var (fileName, csv) = res.Value!;
            var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(csv)).ToArray();
            return Results.File(bytes, "text/csv; charset=utf-8", fileName);
        }).RequireAuthorization(P.PolicyNameFor(P.Reports.Export));

        return v1Group;
    }

    private static async Task<bool> HasPermissionAsync(
        IPermissionEvaluator evaluator,
        ITenantContext tenant,
        string permissionKey,
        CancellationToken ct)
    {
        if (!tenant.UserId.HasValue) return false;
        var effective = await evaluator.GetEffectivePermissionsAsync(
            tenant.UserId.Value, tenant.TenantId, tenant.ActorType, tenant.CompanyType, ct);
        return effective is not null && effective.Permissions.Contains(permissionKey);
    }
}

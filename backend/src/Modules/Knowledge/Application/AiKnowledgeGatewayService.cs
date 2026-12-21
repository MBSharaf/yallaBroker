using Microsoft.EntityFrameworkCore;
using Platform.Modules.Knowledge.Domain;
using Platform.Modules.Knowledge.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Knowledge.Application;

public interface IAiKnowledgeGatewayService
{
    Task<Result<AiKnowledgeSearchResponse>> QueryAuthorizedKnowledgeSignedAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string canonicalRequestPath,
        AiKnowledgeQuery query,
        CancellationToken ct = default);

    Task<Result<AiKnowledgeItemDto>> GetAuthorizedDocumentSignedAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string canonicalRequestPath,
        Guid documentId,
        Guid? conversationId,
        CancellationToken ct = default);
}

/// <summary>
/// Zero-Trust Authorized AI Knowledge Read Gateway (FR-27 + PART 10.5 + Dual-VIP Isolation).
/// Guarantees:
///   1. DeveloperTenantId is derived STRICTLY from X-Platform-Agent-Key + HMAC-SHA256.
///   2. Only Active, non-deleted, IsAiSourceEnabled = true documents of that Developer are ever returned.
///   3. InternalOnly documents are NEVER exposed to Brokerage AI conversations or unverified callers.
///   4. MyVipPartnersOnly &amp; PlatformVipOnly documents are strictly gated by the conversation's verified
///      BrokerageTenantId &amp; IsPlatformVip under BeginVerifiedBrokerageEvaluationScope (BOTH LINQ and SQL RLS!).
/// </summary>
public sealed class AiKnowledgeGatewayService(
    KnowledgeDbContext db,
    IAiAgentAuthenticator authenticator,
    IVipPartnerMembershipReader vipReader,
    IObjectStorage storage,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock) : IAiKnowledgeGatewayService
{
    private const int MaxPageSize = 50;

    public async Task<Result<AiKnowledgeSearchResponse>> QueryAuthorizedKnowledgeSignedAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string canonicalRequestPath,
        AiKnowledgeQuery query,
        CancellationToken ct = default)
    {
        var auth = await authenticator.AuthenticateSignedRequestAsync(
            agentKeyId, timestampHeader, signatureHeader, canonicalRequestPath, query.ConversationId, ct);
        if (auth.IsFailure)
        {
            return auth.Error;
        }

        var ctx = auth.Value!;
        var pageSize = Math.Clamp(query.PageSize <= 0 ? 20 : query.PageSize, 1, MaxPageSize);
        var isPrivateVip = ctx.VerifiedBrokerageTenantId.HasValue
            && await vipReader.IsPrivateVipPartnerAsync(ctx.DeveloperTenantId, ctx.VerifiedBrokerageTenantId.Value, ct);

        var now = clock.UtcNow;
        List<KnowledgeDocument> docs;

        if (ctx.VerifiedBrokerageTenantId.HasValue)
        {
            // Execute STRICTLY under verified Brokerage scope (IsSystemBypass = false) so SQL Server RLS executes!
            using (mutableTenantContext.BeginVerifiedBrokerageEvaluationScope(
                ctx.VerifiedBrokerageTenantId.Value,
                ctx.IsBrokeragePlatformVip,
                ctx.BrokerUserId ?? Guid.Empty))
            {
                var q = BuildAuthorizedAiQuery(ctx.DeveloperTenantId, isPrivateVip, ctx.IsBrokeragePlatformVip, query);
                docs = await q.OrderByDescending(d => d.UpdatedAtUtc ?? d.CreatedAtUtc)
                    .Take(pageSize)
                    .ToListAsync(ct);
            }
        }
        else
        {
            // No conversationId -> PublicApprovedBrokerages AI sources ONLY (never InternalOnly or VIP!)
            using (mutableTenantContext.BeginTemporarySystemBypass())
            {
                var q = BuildPublicOnlyAiQuery(ctx.DeveloperTenantId, query);
                docs = await q.OrderByDescending(d => d.UpdatedAtUtc ?? d.CreatedAtUtc)
                    .Take(pageSize)
                    .ToListAsync(ct);
            }
        }

        var items = docs.Select(d => ToAiItemDto(d, now)).ToList();
        return Result<AiKnowledgeSearchResponse>.Success(new AiKnowledgeSearchResponse(
            ctx.DeveloperTenantId,
            ctx.ConversationId,
            ctx.VerifiedBrokerageTenantId,
            ctx.IsBrokeragePlatformVip,
            isPrivateVip,
            items.Count,
            items));
    }

    public async Task<Result<AiKnowledgeItemDto>> GetAuthorizedDocumentSignedAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string canonicalRequestPath,
        Guid documentId,
        Guid? conversationId,
        CancellationToken ct = default)
    {
        var auth = await authenticator.AuthenticateSignedRequestAsync(
            agentKeyId, timestampHeader, signatureHeader, canonicalRequestPath, conversationId, ct);
        if (auth.IsFailure)
        {
            return auth.Error;
        }

        var ctx = auth.Value!;
        var isPrivateVip = ctx.VerifiedBrokerageTenantId.HasValue
            && await vipReader.IsPrivateVipPartnerAsync(ctx.DeveloperTenantId, ctx.VerifiedBrokerageTenantId.Value, ct);

        KnowledgeDocument? doc;
        if (ctx.VerifiedBrokerageTenantId.HasValue)
        {
            using (mutableTenantContext.BeginVerifiedBrokerageEvaluationScope(
                ctx.VerifiedBrokerageTenantId.Value,
                ctx.IsBrokeragePlatformVip,
                ctx.BrokerUserId ?? Guid.Empty))
            {
                doc = await BuildAuthorizedAiQuery(ctx.DeveloperTenantId, isPrivateVip, ctx.IsBrokeragePlatformVip, new AiKnowledgeQuery())
                    .FirstOrDefaultAsync(d => d.Id == documentId, ct);
            }
        }
        else
        {
            using (mutableTenantContext.BeginTemporarySystemBypass())
            {
                doc = await BuildPublicOnlyAiQuery(ctx.DeveloperTenantId, new AiKnowledgeQuery())
                    .FirstOrDefaultAsync(d => d.Id == documentId, ct);
            }
        }

        if (doc is null)
        {
            return Error.NotFound("AI_KNOWLEDGE_DOC_NOT_FOUND", "Authorized AI knowledge document not found.");
        }

        return Result<AiKnowledgeItemDto>.Success(ToAiItemDto(doc, clock.UtcNow));
    }

    private IQueryable<KnowledgeDocument> BuildAuthorizedAiQuery(
        Guid developerTenantId,
        bool isPrivateVip,
        bool isPlatformVip,
        AiKnowledgeQuery query)
    {
        var q = db.KnowledgeDocuments.AsNoTracking().IgnoreQueryFilters()
            .Where(d => d.TenantId == developerTenantId
                && !d.IsDeleted
                && d.Status == KnowledgeDocumentStatus.Active
                && d.IsAiSourceEnabled
                && (d.VisibilityMode == KnowledgeVisibilityMode.PublicApprovedBrokerages
                    || (d.VisibilityMode == KnowledgeVisibilityMode.MyVipPartnersOnly && isPrivateVip)
                    || (d.VisibilityMode == KnowledgeVisibilityMode.PlatformVipOnly && isPlatformVip)));

        return ApplySearchFilters(q, query);
    }

    private IQueryable<KnowledgeDocument> BuildPublicOnlyAiQuery(Guid developerTenantId, AiKnowledgeQuery query)
    {
        var q = db.KnowledgeDocuments.AsNoTracking().IgnoreQueryFilters()
            .Where(d => d.TenantId == developerTenantId
                && !d.IsDeleted
                && d.Status == KnowledgeDocumentStatus.Active
                && d.IsAiSourceEnabled
                && d.VisibilityMode == KnowledgeVisibilityMode.PublicApprovedBrokerages);

        return ApplySearchFilters(q, query);
    }

    private static IQueryable<KnowledgeDocument> ApplySearchFilters(IQueryable<KnowledgeDocument> q, AiKnowledgeQuery query)
    {
        if (query.ProjectId.HasValue)
        {
            q = q.Where(d => d.ProjectId == query.ProjectId.Value || d.ProjectId == null);
        }

        if (query.Category.HasValue)
        {
            q = q.Where(d => d.Category == query.Category.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            q = q.Where(d =>
                d.Title.Contains(term)
                || (d.Description != null && d.Description.Contains(term))
                || (d.TagsCsv != null && d.TagsCsv.Contains(term))
                || (d.FaqQuestion != null && d.FaqQuestion.Contains(term))
                || (d.FaqAnswer != null && d.FaqAnswer.Contains(term))
                || (d.ProjectName != null && d.ProjectName.Contains(term)));
        }

        return q;
    }

    private AiKnowledgeItemDto ToAiItemDto(KnowledgeDocument doc, DateTime utcNow)
    {
        string? url = null;
        DateTime? exp = null;
        if (doc.CurrentFileVerified && !string.IsNullOrWhiteSpace(doc.CurrentStorageKey))
        {
            var presigned = storage.CreateObjectDownloadUrl(doc.CurrentStorageKey, utcNow);
            url = presigned.Url;
            exp = presigned.ExpiresAtUtc;
        }

        return new AiKnowledgeItemDto(
            doc.Id,
            doc.Title,
            doc.Description,
            doc.Category,
            doc.ProjectId,
            doc.ProjectName,
            doc.UnitId,
            doc.UnitCode,
            doc.VisibilityMode,
            doc.LanguageCode,
            doc.TagsCsv,
            doc.FaqQuestion,
            doc.FaqAnswer,
            doc.CurrentVersionNumber,
            doc.CurrentFileName,
            doc.CurrentContentType,
            url,
            exp,
            doc.UpdatedAtUtc ?? doc.CreatedAtUtc);
    }
}

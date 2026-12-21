using Microsoft.EntityFrameworkCore;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Chat.Application;

public interface IAiInventoryGatewayService
{
    Task<Result<AiLiveInventorySearchResponse>> SearchLiveInventorySignedAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string canonicalRequestPath,
        AiLiveInventorySearchQuery query,
        CancellationToken ct = default);

    Task<Result<AiLiveInventorySearchResponse>> QueryAuthorizedInventoryAsync(
        Guid verifiedDeveloperTenantId,
        AiLiveInventorySearchQuery query,
        CancellationToken ct = default);
}

/// <summary>
/// Authorized AI Live Inventory Gateway (DOC-10 Section 6 + PART 10.5).
/// Derives DeveloperTenantId strictly from X-Platform-Agent-Key, verifies conversation ownership,
/// then evaluates IMarketplaceCatalogReader strictly under the conversation's verified Brokerage
/// context (WITHOUT SystemBypass) so BOTH LINQ AND SQL Server RLS (sec.CatalogIsolationPolicy)
/// guarantee Dual-VIP and SummaryOnly isolation.
/// </summary>
public sealed class AiInventoryGatewayService(
    ChatDbContext db,
    IMarketplaceCatalogReader catalogReader,
    IBrokerageCompanyReader brokerageReader,
    IWebhookSignatureService signatureService,
    ISecretProtector secretProtector,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock) : IAiInventoryGatewayService
{
    private const int MaxResults = 20;

    public async Task<Result<AiLiveInventorySearchResponse>> SearchLiveInventorySignedAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string canonicalRequestPath,
        AiLiveInventorySearchQuery query,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(agentKeyId))
        {
            return Error.Unauthorized("AGENT_KEY_REQUIRED", "Missing X-Platform-Agent-Key header.");
        }

        AiAgentConfiguration? config;
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            config = await db.AiAgentConfigurations.AsNoTracking().IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.AgentKeyId == agentKeyId.Trim() && !c.IsDeleted, ct);
        }

        if (config is null)
        {
            await RecordSecurityAuditAsync(null, "SECURITY_WEBHOOK_UNKNOWN_AGENT", agentKeyId, "Unknown AgentKeyId on AI Gateway", ct);
            return Error.Unauthorized("AGENT_KEY_INVALID", "Invalid AI agent credentials.");
        }

        var rawSecret = secretProtector.Unprotect(config.WebhookHmacSecretProtected);
        var verification = signatureService.VerifySignature(rawSecret, timestampHeader, signatureHeader, canonicalRequestPath, clock.UtcNow);
        if (!verification.IsValid)
        {
            await RecordSecurityAuditAsync(config.TenantId, "SECURITY_WEBHOOK_SIGNATURE_INVALID", config.AgentKeyId, verification.Detail ?? "Invalid signature", ct);
            return Error.Unauthorized("WEBHOOK_SIGNATURE_INVALID", verification.Detail ?? "Invalid signature.");
        }

        return await QueryAuthorizedInventoryAsync(config.TenantId, query, ct);
    }

    public async Task<Result<AiLiveInventorySearchResponse>> QueryAuthorizedInventoryAsync(
        Guid verifiedDeveloperTenantId,
        AiLiveInventorySearchQuery query,
        CancellationToken ct = default)
    {
        Conversation? conv;
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            conv = await db.Conversations.AsNoTracking().IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.Id == query.ConversationId && !c.IsDeleted, ct);
        }

        if (conv is null)
        {
            return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
        }

        if (conv.DeveloperTenantId != verifiedDeveloperTenantId)
        {
            await RecordSecurityAuditAsync(
                verifiedDeveloperTenantId,
                "SECURITY_AI_TENANT_SPOOFING_BLOCKED",
                conv.Id.ToString(),
                $"Agent for developer {verifiedDeveloperTenantId} attempted inventory lookup for conversation owned by {conv.DeveloperTenantId}.",
                ct);
            return Error.Forbidden("AI_TENANT_MISMATCH", "Conversation does not belong to the authenticated developer AI agent.");
        }

        var brokerageIdentity = await brokerageReader.GetBrokerageIdentityAsync(conv.BrokerageTenantId, ct);
        var isPlatformVip = brokerageIdentity?.IsPlatformVip ?? false;
        var pageSize = Math.Clamp(query.PageSize <= 0 ? 10 : query.PageSize, 1, MaxResults);

        // Execute strictly as the verified Brokerage (IsSystemBypass = false) so BOTH LINQ and SQL Server RLS execute!
        using (mutableTenantContext.BeginVerifiedBrokerageEvaluationScope(conv.BrokerageTenantId, isPlatformVip, conv.BrokerUserId))
        {
            var projectResults = await catalogReader.SearchProjectsAsync(
                new MarketplaceProjectFilter(
                    Search: query.Search,
                    DeveloperId: verifiedDeveloperTenantId,
                    MaxPrice: query.MaxPrice,
                    Page: 1,
                    PageSize: pageSize),
                ct);

            var unitResults = await catalogReader.SearchUnitsAsync(
                new MarketplaceUnitFilter(
                    Search: query.Search,
                    DeveloperId: verifiedDeveloperTenantId,
                    ProjectId: query.ProjectId ?? conv.ContextProjectId,
                    MaxPrice: query.MaxPrice,
                    MinArea: query.MinArea,
                    Bedrooms: query.Bedrooms,
                    Page: 1,
                    PageSize: pageSize),
                ct);

            var summaryModels = new List<MarketplaceUnitTypeSummary>();
            var summaryProjectIds = projectResults.Items.Where(p => p.IsSummaryOnly).Select(p => p.Id).Take(3).ToList();
            foreach (var summaryProjectId in summaryProjectIds)
            {
                var detail = await catalogReader.GetProjectDetailAsync(summaryProjectId, ct);
                if (detail is not null && detail.SummaryOnlyModels.Count > 0)
                {
                    summaryModels.AddRange(detail.SummaryOnlyModels);
                }
            }

            var safeProjects = projectResults.Items.Select(p => new AiLiveProjectDto(
                p.Id, p.Name, p.City, p.District, p.IsSummaryOnly,
                p.FromPrice, p.CurrencyCode,
                // Strict SummaryOnly invariant: NEVER expose exact available unit count!
                AvailableUnitsCount: p.IsSummaryOnly ? null : p.AvailableUnitsCount,
                p.DownPaymentPercent, p.InstallmentYears, p.ActiveOfferCount,
                p.IsPrivateVipAccess, p.IsEarlyAccessActive)).ToList();

            var safeUnits = unitResults.Items.Select(u => new AiLiveUnitDto(
                u.Id, u.ProjectId, u.ProjectName, u.Code, u.UnitType, u.AreaSqm,
                u.Bedrooms, u.Bathrooms, u.Price, u.CurrencyCode, u.DownPayment,
                u.Status, u.IsPrivateVipAccess, u.IsEarlyAccessActive, u.HasActiveOffer)).ToList();

            return Result<AiLiveInventorySearchResponse>.Success(new AiLiveInventorySearchResponse(
                conv.Id,
                verifiedDeveloperTenantId,
                conv.BrokerageTenantId,
                isPlatformVip,
                safeProjects,
                safeUnits,
                summaryModels));
        }
    }

    private async Task RecordSecurityAuditAsync(Guid? tenantId, string action, string entityId, string detail, CancellationToken ct)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            db.AddAuditEntry(clock, new AuditEntry(
                action,
                "AiGateway",
                entityId,
                OverrideTenantId: tenantId,
                OverrideActorType: ActorType.AiAgent,
                NewValuesJson: AuditJson.Serialize(new { detail }),
                OperationResult: AuditOperationResult.Denied));
            await db.SaveChangesAsync(ct);
        }
    }
}

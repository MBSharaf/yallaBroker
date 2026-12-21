using Microsoft.EntityFrameworkCore;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Chat.Application;

/// <summary>
/// Cross-module Zero-Trust AI authenticator reusing Chat's AiAgentConfigurations &amp; HMAC-SHA256 signing.
/// Derives DeveloperTenantId strictly from X-Platform-Agent-Key and validates conversation ownership when present.
/// </summary>
public sealed class AiAgentAuthenticator(
    ChatDbContext db,
    IBrokerageCompanyReader brokerageReader,
    IWebhookSignatureService signatureService,
    ISecretProtector secretProtector,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock) : IAiAgentAuthenticator
{
    public async Task<Result<VerifiedAiAgentContext>> AuthenticateSignedRequestAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string canonicalPayload,
        Guid? conversationId,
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
            await RecordSecurityAuditAsync(null, "SECURITY_AI_GATEWAY_UNKNOWN_AGENT", agentKeyId.Trim(), "Unknown AgentKeyId on AI Knowledge Gateway.", ct);
            return Error.Unauthorized("AGENT_KEY_INVALID", "Invalid AI agent credentials.");
        }

        var rawSecret = secretProtector.Unprotect(config.WebhookHmacSecretProtected);
        var verification = signatureService.VerifySignature(rawSecret, timestampHeader, signatureHeader, canonicalPayload, clock.UtcNow);
        if (!verification.IsValid)
        {
            await RecordSecurityAuditAsync(config.TenantId, "SECURITY_AI_GATEWAY_SIGNATURE_INVALID", config.AgentKeyId, verification.Detail ?? "Invalid signature.", ct);
            return Error.Unauthorized("WEBHOOK_SIGNATURE_INVALID", verification.Detail ?? "Invalid signature.");
        }

        if (!conversationId.HasValue)
        {
            return new VerifiedAiAgentContext(
                config.TenantId,
                config.AgentKeyId,
                ConversationId: null,
                VerifiedBrokerageTenantId: null,
                IsBrokeragePlatformVip: false,
                BrokerUserId: null);
        }

        Conversation? conv;
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            conv = await db.Conversations.AsNoTracking().IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.Id == conversationId.Value && !c.IsDeleted, ct);
        }

        if (conv is null)
        {
            return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
        }

        if (conv.DeveloperTenantId != config.TenantId)
        {
            await RecordSecurityAuditAsync(
                config.TenantId,
                "SECURITY_AI_TENANT_SPOOFING_BLOCKED",
                conv.Id.ToString(),
                $"Agent for developer {config.TenantId} attempted knowledge lookup using conversation owned by {conv.DeveloperTenantId}.",
                ct);
            return Error.Forbidden("AI_TENANT_MISMATCH", "Conversation does not belong to the authenticated developer AI agent.");
        }

        var brokerageIdentity = await brokerageReader.GetBrokerageIdentityAsync(conv.BrokerageTenantId, ct);
        return new VerifiedAiAgentContext(
            config.TenantId,
            config.AgentKeyId,
            conv.Id,
            conv.BrokerageTenantId,
            brokerageIdentity?.IsPlatformVip ?? false,
            conv.BrokerUserId);
    }

    private async Task RecordSecurityAuditAsync(Guid? tenantId, string action, string entityId, string detail, CancellationToken ct)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            db.AddAuditEntry(clock, new AuditEntry(
                action,
                "AiKnowledgeGateway",
                entityId,
                OverrideTenantId: tenantId,
                OverrideActorType: ActorType.AiAgent,
                NewValuesJson: AuditJson.Serialize(new { detail }),
                OperationResult: AuditOperationResult.Denied));
            await db.SaveChangesAsync(ct);
        }
    }
}

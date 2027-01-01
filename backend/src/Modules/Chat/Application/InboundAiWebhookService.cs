using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Modules.Chat.Realtime;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Chat.Application;

public interface IInboundAiWebhookService
{
    Task<Result<InboundAiWebhookResult>> HandleInboundMessageAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string? idempotencyKey,
        string? correlationId,
        string rawBody,
        CancellationToken ct = default);

    Task<Result> HandleInboundTypingAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string rawBody,
        CancellationToken ct = default);
}

/// <summary>
/// Receives signed inbound AI webhooks (DOC-10 Section 4):
/// - Zero-Trust tenant derivation strictly from X-Platform-Agent-Key + HMAC-SHA256
/// - Idempotency protection via UQ_WebhookEvents_Tenant_Direction_IdempotencyKey
/// - Human Takeover race-condition guard (suppresses late AI replies when HumanActive/Closed/Archived)
/// - Dual-VIP &amp; SummaryOnly referenced-unit filtering under verified Brokerage context
/// </summary>
public sealed class InboundAiWebhookService(
    ChatDbContext db,
    IMarketplaceCatalogReader catalogReader,
    IBrokerageCompanyReader brokerageReader,
    IWebhookSignatureService signatureService,
    ISecretProtector secretProtector,
    IChatRealtimeBroadcaster realtime,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock) : IInboundAiWebhookService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public Task<Result<InboundAiWebhookResult>> HandleInboundMessageAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string? idempotencyKey,
        string? correlationId,
        string rawBody,
        CancellationToken ct = default)
        => db.RetryOnConflictAsync(
            () => DeliverInboundMessageAsync(agentKeyId, timestampHeader, signatureHeader, idempotencyKey, correlationId, rawBody, ct), ct);

    private async Task<Result<InboundAiWebhookResult>> DeliverInboundMessageAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string? idempotencyKey,
        string? correlationId,
        string rawBody,
        CancellationToken ct)
    {
        var auth = await AuthenticateAgentAsync(agentKeyId, timestampHeader, signatureHeader, rawBody, ct);
        if (!auth.IsSuccess)
        {
            return auth.Error!;
        }

        if (string.IsNullOrWhiteSpace(idempotencyKey))
        {
            return Error.Validation("IDEMPOTENCY_KEY_REQUIRED", "Missing X-Idempotency-Key header.");
        }

        InboundAiMessageWebhookRequest? payload;
        try
        {
            payload = JsonSerializer.Deserialize<InboundAiMessageWebhookRequest>(rawBody, JsonOptions);
        }
        catch (JsonException)
        {
            return Error.Validation("INVALID_WEBHOOK_JSON", "Malformed JSON webhook payload.");
        }

        if (payload is null || payload.ConversationId == Guid.Empty)
        {
            return Error.Validation("INVALID_WEBHOOK_PAYLOAD", "conversationId is required.");
        }

        if (string.IsNullOrWhiteSpace(payload.TextContent) && !payload.RequestHumanEscalation)
        {
            return Error.Validation("EMPTY_AI_REPLY", "textContent or requestHumanEscalation is required.");
        }

        var config = auth.Value!;
        var verifiedDevId = config.TenantId;
        var cleanIdemKey = idempotencyKey.Trim();
        var cleanCorr = string.IsNullOrWhiteSpace(correlationId) ? mutableTenantContext.CorrelationId : correlationId.Trim();

        // Zero-Trust BR-14: reject immediately if payload tries to spoof another DeveloperTenantId
        if (payload.DeveloperTenantId.HasValue && payload.DeveloperTenantId.Value != verifiedDevId)
        {
            await RecordSecurityAuditAsync(verifiedDevId, "SECURITY_AI_TENANT_SPOOFING_BLOCKED", payload.ConversationId.ToString(), "Payload developerTenantId mismatch.", ct);
            return Error.Forbidden("AI_TENANT_MISMATCH", "Payload developerTenantId does not match authenticated agent.");
        }

        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            // 1. Idempotency check BEFORE creating any message
            var existingEvent = await db.WebhookEvents.AsNoTracking().IgnoreQueryFilters()
                .FirstOrDefaultAsync(e => e.TenantId == verifiedDevId
                    && e.Direction == WebhookDirection.Inbound
                    && e.IdempotencyKey == cleanIdemKey
                    && !e.IsDeleted, ct);

            if (existingEvent is not null)
            {
                var currentState = await db.Conversations.AsNoTracking().IgnoreQueryFilters()
                    .Where(c => c.Id == payload.ConversationId)
                    .Select(c => c.State)
                    .FirstOrDefaultAsync(ct);
                return Result<InboundAiWebhookResult>.Success(new InboundAiWebhookResult(
                    "duplicate_ignored",
                    existingEvent.CreatedMessageId,
                    currentState));
            }

            // 2. Verify conversation exists and belongs to verified developer tenant
            var conversation = await db.Conversations.IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.Id == payload.ConversationId && !c.IsDeleted, ct);

            if (conversation is null)
            {
                return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
            }

            if (conversation.DeveloperTenantId != verifiedDevId)
            {
                await RecordSecurityAuditAsync(verifiedDevId, "SECURITY_AI_TENANT_SPOOFING_BLOCKED", conversation.Id.ToString(), "Agent attempted to post into another developer's conversation.", ct);
                return Error.Forbidden("AI_TENANT_MISMATCH", "Conversation does not belong to the authenticated developer AI agent.");
            }

            var now = clock.UtcNow;

            // 3. Human Takeover Race-Condition Guard (DOC-10 Section 3.2 & 4):
            // Never deliver an AI message when a human employee is active or conversation is closed/archived.
            if (conversation.State is ConversationState.HumanActive or ConversationState.Closed or ConversationState.Archived)
            {
                var suppressedEvent = WebhookEvent.Record(
                    verifiedDevId, WebhookDirection.Inbound, Guid.CreateVersion7(),
                    payload.EventType ?? "ai.message.reply", cleanIdemKey, conversation.Id,
                    createdMessageId: null, cleanCorr, "suppressed_human_active", now);
                db.WebhookEvents.Add(suppressedEvent);
                await TrySaveIdempotentAsync(ct);

                return Result<InboundAiWebhookResult>.Success(new InboundAiWebhookResult(
                    "suppressed_human_active",
                    null,
                    conversation.State));
            }

            // 4. Filter referencedUnitIds strictly under the verified Brokerage context (Dual-VIP + SummaryOnly guard!)
            var authorizedUnitCards = new List<ReferencedUnitPreviewDto>();
            var filteredUnauthorizedCount = 0;
            if (payload.ReferencedUnitIds is { Count: > 0 })
            {
                var requestedIds = payload.ReferencedUnitIds.Distinct().Take(10).ToArray();
                var brokerageIdentity = await brokerageReader.GetBrokerageIdentityAsync(conversation.BrokerageTenantId, ct);
                var isPlatformVip = brokerageIdentity?.IsPlatformVip ?? false;

                IReadOnlyList<MarketplaceUnitCard> visibleUnits;
                using (mutableTenantContext.BeginVerifiedBrokerageEvaluationScope(conversation.BrokerageTenantId, isPlatformVip, conversation.BrokerUserId))
                {
                    visibleUnits = await catalogReader.GetUnitsByIdsAsync(requestedIds, ct);
                }

                var allowedFromSameDev = visibleUnits.Where(u => u.DeveloperId == verifiedDevId).ToList();
                filteredUnauthorizedCount = requestedIds.Length - allowedFromSameDev.Count;
                authorizedUnitCards = allowedFromSameDev.Select(ReferencedUnitPreviewDto.From).ToList();

                if (filteredUnauthorizedCount > 0)
                {
                    db.AddAuditEntry(clock, new AuditEntry(
                        "SECURITY_AI_UNIT_REFERENCE_FILTERED",
                        nameof(Conversation),
                        conversation.Id.ToString(),
                        OverrideTenantId: verifiedDevId,
                        OverrideActorType: ActorType.AiAgent,
                        NewValuesJson: AuditJson.Serialize(new { Requested = requestedIds.Length, Filtered = filteredUnauthorizedCount }),
                        OperationResult: AuditOperationResult.Denied));
                }
            }

            var referencedJson = authorizedUnitCards.Count > 0
                ? JsonSerializer.Serialize(authorizedUnitCards.Select(u => u.UnitId).ToArray(), JsonOptions)
                : null;

            ChatMessage? createdMessage = null;
            if (!string.IsNullOrWhiteSpace(payload.TextContent))
            {
                createdMessage = ChatMessage.Create(
                    conversation.Id,
                    conversation.DeveloperTenantId,
                    conversation.BrokerageTenantId,
                    ChatSenderType.AiAssistant,
                    senderUserId: null,
                    senderDisplayName: config.AssistantDisplayNameEn,
                    payload.MessageType == ChatMessageType.SystemNotice ? ChatMessageType.Text : payload.MessageType,
                    payload.TextContent,
                    now,
                    clientMessageId: null,
                    inReplyToMessageId: payload.InReplyToMessageId,
                    referencedUnitIdsJson: referencedJson);

                db.ChatMessages.Add(createdMessage);
                conversation.RecordMessage(ChatSenderType.AiAssistant, payload.TextContent, now);
            }

            var escalated = false;
            if (payload.RequestHumanEscalation && conversation.State == ConversationState.AiActive)
            {
                conversation.RequestHumanEscalation(payload.EscalationReason, now);
                escalated = true;
            }

            var ledger = WebhookEvent.Record(
                verifiedDevId,
                WebhookDirection.Inbound,
                Guid.CreateVersion7(),
                payload.EventType ?? "ai.message.reply",
                cleanIdemKey,
                conversation.Id,
                createdMessage?.Id,
                cleanCorr,
                escalated ? "delivered_and_escalated" : "delivered",
                now);
            db.WebhookEvents.Add(ledger);

            // Emit Outbox notifications through Phase 10 unified engine
            if (createdMessage is not null)
            {
                db.AddOutboxEvent(new ChatNotificationOutboxDomainEvent(new ChatNotificationOutboxPayload(
                    Guid.CreateVersion7(),
                    now,
                    conversation.Id,
                    conversation.DeveloperTenantId,
                    conversation.BrokerageTenantId,
                    TargetUserId: conversation.BrokerUserId,
                    NotifyDeveloperSupportTeam: false,
                    IsHumanReply: false,
                    IsHighPriority: false,
                    TitleEn: $"{config.AssistantDisplayNameEn} replied",
                    TitleAr: $"{config.AssistantDisplayNameAr} رد عليك",
                    BodyEn: Truncate(payload.TextContent!, 160),
                    BodyAr: Truncate(payload.TextContent!, 160),
                    DeepLink: $"/portal/chat/{conversation.Id}")), verifiedDevId);
            }

            if (escalated)
            {
                db.AddOutboxEvent(new ChatNotificationOutboxDomainEvent(new ChatNotificationOutboxPayload(
                    Guid.CreateVersion7(),
                    now,
                    conversation.Id,
                    conversation.DeveloperTenantId,
                    conversation.BrokerageTenantId,
                    TargetUserId: null,
                    NotifyDeveloperSupportTeam: true,
                    IsHumanReply: false,
                    IsHighPriority: true,
                    TitleEn: $"Human assistance requested — {conversation.BrokerageName}",
                    TitleAr: $"بروكر من {conversation.BrokerageName} عايز يكلم موظف",
                    BodyEn: string.IsNullOrWhiteSpace(payload.EscalationReason)
                        ? $"{conversation.BrokerDisplayName} needs a sales advisor in {conversation.ContextProjectName ?? conversation.DeveloperName}."
                        : payload.EscalationReason.Trim(),
                    BodyAr: !HasArabic(payload.EscalationReason)
                        ? $"{conversation.BrokerDisplayName} محتاج موظف مبيعات بخصوص {conversation.ContextProjectName ?? conversation.DeveloperName}."
                        : payload.EscalationReason!.Trim(),
                    DeepLink: $"/portal/chat/{conversation.Id}")), verifiedDevId);
            }

            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                // Concurrent duplicate webhook race caught by UQ_WebhookEvents_Tenant_Direction_IdempotencyKey
                var raceEvent = await db.WebhookEvents.AsNoTracking().IgnoreQueryFilters()
                    .FirstOrDefaultAsync(e => e.TenantId == verifiedDevId
                        && e.Direction == WebhookDirection.Inbound
                        && e.IdempotencyKey == cleanIdemKey, ct);
                if (raceEvent is not null)
                {
                    return Result<InboundAiWebhookResult>.Success(new InboundAiWebhookResult(
                        "duplicate_ignored",
                        raceEvent.CreatedMessageId,
                        conversation.State));
                }

                throw;
            }

            // Broadcast real-time events via SignalR
            if (createdMessage is not null)
            {
                var dto = new ChatMessageDto(
                    createdMessage.Id, createdMessage.ConversationId, createdMessage.SenderType,
                    createdMessage.SenderUserId, createdMessage.SenderDisplayName, createdMessage.MessageType,
                    createdMessage.TextContent, createdMessage.DeliveryStatus, createdMessage.ClientMessageId,
                    createdMessage.InReplyToMessageId, [], authorizedUnitCards, createdMessage.CreatedAtUtc,
                    createdMessage.ReadByBrokerAtUtc, createdMessage.ReadByDeveloperAtUtc);

                await realtime.BroadcastMessageAsync(conversation.DeveloperTenantId, conversation.BrokerageTenantId, dto, ct);
            }

            if (escalated)
            {
                await realtime.BroadcastStateChangedAsync(
                    conversation.DeveloperTenantId,
                    conversation.BrokerageTenantId,
                    new ChatStateChangedEvent(
                        conversation.Id, conversation.State, conversation.ActiveHumanEmployeeId,
                        conversation.ActiveHumanDisplayName, conversation.TakeoverStartedAtUtc,
                        conversation.TakeoverEndedAtUtc, conversation.EscalationReason, now),
                    ct);
            }

            return Result<InboundAiWebhookResult>.Success(new InboundAiWebhookResult(
                escalated ? "delivered_and_escalated" : "delivered",
                createdMessage?.Id,
                conversation.State,
                filteredUnauthorizedCount));
        }
    }

    public async Task<Result> HandleInboundTypingAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string rawBody,
        CancellationToken ct = default)
    {
        var auth = await AuthenticateAgentAsync(agentKeyId, timestampHeader, signatureHeader, rawBody, ct);
        if (!auth.IsSuccess)
        {
            return Result.Failure(auth.Error!);
        }

        InboundAiTypingWebhookRequest? payload;
        try
        {
            payload = JsonSerializer.Deserialize<InboundAiTypingWebhookRequest>(rawBody, JsonOptions);
        }
        catch (JsonException)
        {
            return Result.Failure(Error.Validation("INVALID_WEBHOOK_JSON", "Malformed JSON payload."));
        }

        if (payload is null || payload.ConversationId == Guid.Empty)
        {
            return Result.Failure(Error.Validation("INVALID_WEBHOOK_PAYLOAD", "conversationId is required."));
        }

        var config = auth.Value!;
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var conv = await db.Conversations.AsNoTracking().IgnoreQueryFilters()
                .Where(c => c.Id == payload.ConversationId && !c.IsDeleted)
                .Select(c => new { c.Id, c.DeveloperTenantId, c.State })
                .FirstOrDefaultAsync(ct);

            if (conv is null)
            {
                return Result.Failure(Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found."));
            }

            if (conv.DeveloperTenantId != config.TenantId)
            {
                await RecordSecurityAuditAsync(config.TenantId, "SECURITY_AI_TENANT_SPOOFING_BLOCKED", conv.Id.ToString(), "Typing webhook tenant mismatch.", ct);
                return Result.Failure(Error.Forbidden("AI_TENANT_MISMATCH", "Conversation does not belong to this agent."));
            }

            if (conv.State == ConversationState.AiActive)
            {
                await realtime.BroadcastTypingAsync(
                    conv.Id,
                    new ChatTypingEvent(conv.Id, ChatSenderType.AiAssistant, config.AssistantDisplayNameEn, payload.IsTyping, clock.UtcNow),
                    ct);
            }
        }

        return Result.Success();
    }

    private async Task<Result<AiAgentConfiguration>> AuthenticateAgentAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string rawBody,
        CancellationToken ct)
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
            await RecordSecurityAuditAsync(null, "SECURITY_WEBHOOK_UNKNOWN_AGENT", agentKeyId, "Unknown AgentKeyId on inbound webhook.", ct);
            return Error.Unauthorized("AGENT_KEY_INVALID", "Invalid AI agent credentials.");
        }

        var rawSecret = secretProtector.Unprotect(config.WebhookHmacSecretProtected);
        var verification = signatureService.VerifySignature(rawSecret, timestampHeader, signatureHeader, rawBody, clock.UtcNow);
        if (!verification.IsValid)
        {
            await RecordSecurityAuditAsync(config.TenantId, "SECURITY_WEBHOOK_SIGNATURE_INVALID", config.AgentKeyId, verification.Detail ?? "Invalid signature.", ct);
            return Error.Unauthorized("WEBHOOK_SIGNATURE_INVALID", verification.Detail ?? "Invalid webhook signature.");
        }

        return Result<AiAgentConfiguration>.Success(config);
    }

    private async Task TrySaveIdempotentAsync(CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            // Ignore duplicate idempotency race on suppressed events
        }
    }

    private async Task RecordSecurityAuditAsync(Guid? tenantId, string action, string entityId, string detail, CancellationToken ct)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            db.AddAuditEntry(clock, new AuditEntry(
                action,
                "AiWebhook",
                entityId,
                OverrideTenantId: tenantId,
                OverrideActorType: ActorType.AiAgent,
                NewValuesJson: AuditJson.Serialize(new { detail }),
                OperationResult: AuditOperationResult.Denied));
            await db.SaveChangesAsync(ct);
        }
    }

    /// <summary>The assistant often gives its reason in English, which says nothing to an employee who reads Arabic.</summary>
    private static bool HasArabic(string? text)
        => text?.Any(letter => letter is >= '\u0600' and <= '\u06FF') == true;

    private static string Truncate(string text, int maxLen)
        => text.Length <= maxLen ? text : text[..maxLen] + "...";
}

internal sealed class ChatNotificationOutboxDomainEvent(ChatNotificationOutboxPayload payload) : IDomainEvent
{
    public Guid EventId => payload.EventId;
    public DateTime OccurredAtUtc => payload.OccurredAtUtc;
    public string EventType => ChatOutboxEventTypes.ChatNotificationDispatch;
    public ChatNotificationOutboxPayload Payload => payload;
}

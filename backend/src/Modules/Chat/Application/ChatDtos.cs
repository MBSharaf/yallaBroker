using Platform.Modules.Chat.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Chat.Application;

public sealed record StartConversationRequest(
    Guid DeveloperTenantId,
    Guid? ProjectId = null,
    Guid? UnitId = null,
    string? InitialMessage = null);

public sealed record ConversationFilter(
    ConversationState? State = null,
    Guid? DeveloperId = null,
    Guid? ProjectId = null,
    string? Search = null,
    bool UnreadOnly = false,
    int Page = 1,
    int PageSize = 25);

public sealed record ConversationSummaryDto(
    Guid Id,
    Guid DeveloperTenantId,
    string DeveloperName,
    Guid BrokerageTenantId,
    string BrokerageName,
    Guid BrokerUserId,
    string BrokerDisplayName,
    Guid? ContextProjectId,
    string? ContextProjectName,
    Guid? ContextUnitId,
    string? ContextUnitCode,
    ConversationState State,
    string AssistantDisplayNameEn,
    string AssistantDisplayNameAr,
    Guid? ActiveHumanEmployeeId,
    string? ActiveHumanDisplayName,
    DateTime? TakeoverStartedAtUtc,
    DateTime? TakeoverEndedAtUtc,
    string? EscalationReason,
    string? LastMessagePreview,
    DateTime LastMessageAtUtc,
    int UnreadCount,
    byte[] RowVersion,
    byte? BrokerRating);

public sealed record TakeoverLogDto(
    Guid Id,
    Guid EmployeeUserId,
    string EmployeeDisplayName,
    DateTime StartedAtUtc,
    DateTime? EndedAtUtc,
    string? HandbackReason);

public sealed record ConversationDetailDto(
    ConversationSummaryDto Summary,
    bool IsAiAgentEnabled,
    IReadOnlyList<TakeoverLogDto> TakeoverHistory,
    IReadOnlyList<ChatAttachmentDto> SharedAttachments);

public sealed record PrepareChatAttachmentRequest(
    string FileName,
    string ContentType,
    long SizeBytes,
    int? DurationSeconds = null,
    bool IsVoiceNote = false);

public sealed record PrepareChatAttachmentResponse(
    Guid AttachmentId,
    string StorageKey,
    string UploadUrl,
    string Method,
    DateTime ExpiresAtUtc,
    IReadOnlyDictionary<string, string> RequiredHeaders);

public sealed record ChatAttachmentDto(
    Guid Id,
    Guid? MessageId,
    string FileName,
    string ContentType,
    long SizeBytes,
    int? DurationSeconds,
    ChatMessageType AttachmentKind,
    string DownloadUrl,
    DateTime UrlExpiresAtUtc,
    DateTime CreatedAtUtc);

/// <param name="PhotoUrl">The unit's own photo, or the cover of its project. Empty when neither has one.</param>
public sealed record ReferencedUnitPreviewDto(
    Guid UnitId,
    Guid ProjectId,
    string ProjectName,
    string? UnitCode,
    decimal Price,
    string CurrencyCode,
    decimal AreaSqm,
    int? Bedrooms,
    byte Status,
    bool IsSummaryOnly,
    string? PhotoUrl = null)
{
    /// <summary>The card comes from the marketplace reader, so everything on it, the photo too, is something this brokerage may see.</summary>
    internal static ReferencedUnitPreviewDto From(MarketplaceUnitCard unit) => new(
        unit.Id, unit.ProjectId, unit.ProjectName, unit.Code, unit.Price, unit.CurrencyCode,
        unit.AreaSqm, unit.Bedrooms, unit.Status, IsSummaryOnly: false, unit.CoverImageUrl);
}

public sealed record ChatMessageDto(
    Guid Id,
    Guid ConversationId,
    ChatSenderType SenderType,
    Guid? SenderUserId,
    string SenderDisplayName,
    ChatMessageType MessageType,
    string? TextContent,
    ChatMessageDeliveryStatus DeliveryStatus,
    string? ClientMessageId,
    Guid? InReplyToMessageId,
    IReadOnlyList<ChatAttachmentDto> Attachments,
    IReadOnlyList<ReferencedUnitPreviewDto> ReferencedUnits,
    DateTime CreatedAtUtc,
    DateTime? ReadByBrokerAtUtc,
    DateTime? ReadByDeveloperAtUtc);

public sealed record SendChatMessageRequest(
    ChatMessageType MessageType = ChatMessageType.Text,
    string? TextContent = null,
    IReadOnlyList<Guid>? AttachmentIds = null,
    string? ClientMessageId = null,
    Guid? InReplyToMessageId = null,
    bool AutoTakeover = false);

public sealed record EscalateConversationRequest(string? Reason = null);

public sealed record TakeoverConversationRequest(byte[]? RowVersion = null);

public sealed record HandbackConversationRequest(string? Reason = null);

public sealed record RateConversationRequest(byte Stars);

public sealed record SendTypingRequest(bool IsTyping);

public sealed record DeveloperChatDashboardDto(
    DeveloperChatKpiSummary Kpis,
    bool IsAiAgentEnabled,
    bool UseBuiltInSandbox,
    string AssistantDisplayNameEn,
    string AssistantDisplayNameAr,
    int WebhookSucceededLast24h,
    int WebhookRetryingCount,
    int WebhookDeadLetterCount,
    IReadOnlyList<ConversationSummaryDto> AttentionQueue,
    double? AverageRating,
    int RatingsCount);

public sealed record AiAgentConfigDto(
    Guid Id,
    Guid DeveloperTenantId,
    string AssistantDisplayNameEn,
    string AssistantDisplayNameAr,
    bool IsEnabled,
    bool UseBuiltInSandbox,
    string AgentKeyId,
    bool HasHmacSecret,
    string? OutboundWebhookUrl,
    int TimeoutSeconds,
    int MaxRetryAttempts,
    string EscalationKeywordsCsv,
    DateTime CredentialsRotatedAtUtc,
    byte[] RowVersion);

public sealed record UpdateAiAgentConfigRequest(
    string AssistantDisplayNameEn,
    string AssistantDisplayNameAr,
    bool IsEnabled,
    bool UseBuiltInSandbox,
    string? OutboundWebhookUrl,
    int TimeoutSeconds = 10,
    int MaxRetryAttempts = 5,
    string? EscalationKeywordsCsv = null);

public sealed record RotateAiAgentCredentialsResponse(
    string AgentKeyId,
    string WebhookHmacSecretOnce,
    DateTime RotatedAtUtc);

public sealed record WebhookDeliveryFilter(
    WebhookDeliveryStatus? Status = null,
    Guid? ConversationId = null,
    Guid? DeveloperTenantId = null,
    int Page = 1,
    int PageSize = 25);

public sealed record WebhookDeliveryDto(
    Guid Id,
    Guid DeveloperTenantId,
    Guid EventId,
    string EventType,
    Guid? ConversationId,
    string CorrelationId,
    string IdempotencyKey,
    string TargetUrl,
    WebhookDeliveryStatus Status,
    int AttemptCount,
    int MaxAttempts,
    int? LastHttpStatusCode,
    int? LastLatencyMs,
    string? LastError,
    DateTime? NextRetryAtUtc,
    DateTime? LastAttemptAtUtc,
    DateTime? CompletedAtUtc,
    int ReplayedCount,
    DateTime CreatedAtUtc);

public sealed record InboundAiMessageWebhookRequest(
    string EventType,
    Guid ConversationId,
    Guid? InReplyToMessageId = null,
    ChatMessageType MessageType = ChatMessageType.Text,
    string? TextContent = null,
    IReadOnlyList<Guid>? ReferencedUnitIds = null,
    bool RequestHumanEscalation = false,
    string? EscalationReason = null,
    Guid? DeveloperTenantId = null);

public sealed record InboundAiTypingWebhookRequest(
    Guid ConversationId,
    bool IsTyping,
    Guid? DeveloperTenantId = null);

public sealed record InboundAiWebhookResult(
    string Status,
    Guid? MessageId,
    ConversationState ConversationState,
    int FilteredUnauthorizedUnitCount = 0);

public sealed record AiLiveInventorySearchQuery(
    Guid ConversationId,
    string? Search = null,
    Guid? ProjectId = null,
    int? Bedrooms = null,
    decimal? MaxPrice = null,
    decimal? MinArea = null,
    int PageSize = 10);

public sealed record AiLiveProjectDto(
    Guid ProjectId,
    string Name,
    string City,
    string District,
    bool IsSummaryOnly,
    decimal? FromPrice,
    string CurrencyCode,
    int? AvailableUnitsCount,
    decimal? DownPaymentPercent,
    int? InstallmentYears,
    int ActiveOfferCount,
    bool IsPrivateVipAccess,
    bool IsEarlyAccessActive);

public sealed record AiLiveUnitDto(
    Guid UnitId,
    Guid ProjectId,
    string ProjectName,
    string UnitCode,
    byte UnitType,
    decimal AreaSqm,
    int? Bedrooms,
    int? Bathrooms,
    decimal Price,
    string CurrencyCode,
    decimal? DownPayment,
    byte Status,
    bool IsPrivateVipAccess,
    bool IsEarlyAccessActive,
    bool HasActiveOffer);

public sealed record AiLiveInventorySearchResponse(
    Guid ConversationId,
    Guid DeveloperTenantId,
    Guid BrokerageTenantId,
    bool BrokerageIsPlatformVip,
    IReadOnlyList<AiLiveProjectDto> Projects,
    IReadOnlyList<AiLiveUnitDto> Units,
    IReadOnlyList<MarketplaceUnitTypeSummary> SummaryOnlyModels);

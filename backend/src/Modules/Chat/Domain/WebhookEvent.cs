using Platform.Shared.Entities;

namespace Platform.Modules.Chat.Domain;

/// <summary>
/// Deduplication ledger enforcing strict idempotency on inbound and outbound AI webhooks (DOC-10).
/// Unique index on (TenantId, Direction, IdempotencyKey) blocks duplicate message creation even under race conditions.
/// </summary>
public sealed class WebhookEvent : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public WebhookDirection Direction { get; private set; }
    public Guid EventId { get; private set; }
    public string EventType { get; private set; } = string.Empty;
    public string IdempotencyKey { get; private set; } = string.Empty;
    public Guid? ConversationId { get; private set; }
    public Guid? CreatedMessageId { get; private set; }
    public string CorrelationId { get; private set; } = string.Empty;
    public string Outcome { get; private set; } = string.Empty;
    public DateTime ReceivedAtUtc { get; private set; }

    private WebhookEvent() { }

    public static WebhookEvent Record(
        Guid developerTenantId,
        WebhookDirection direction,
        Guid eventId,
        string eventType,
        string idempotencyKey,
        Guid? conversationId,
        Guid? createdMessageId,
        string correlationId,
        string outcome,
        DateTime utcNow)
    {
        return new WebhookEvent
        {
            TenantId = developerTenantId,
            Direction = direction,
            EventId = eventId,
            EventType = eventType.Trim(),
            IdempotencyKey = idempotencyKey.Trim(),
            ConversationId = conversationId,
            CreatedMessageId = createdMessageId,
            CorrelationId = correlationId.Trim(),
            Outcome = outcome.Trim()[..Math.Min(outcome.Trim().Length, 120)],
            ReceivedAtUtc = utcNow,
            CreatedAtUtc = utcNow
        };
    }

    public void UpdateOutcome(string outcome, Guid? createdMessageId, DateTime utcNow)
    {
        Outcome = outcome.Trim()[..Math.Min(outcome.Trim().Length, 120)];
        CreatedMessageId = createdMessageId ?? CreatedMessageId;
        UpdatedAtUtc = utcNow;
    }
}

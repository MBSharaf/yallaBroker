using System.Linq.Expressions;
using Platform.Shared.Entities;

namespace Platform.Modules.Chat.Domain;

/// <summary>
/// Persistent outbound webhook delivery log with exponential backoff retries and Dead Letter Queue (DOC-10).
/// Never stores raw HMAC secrets or signature values.
/// </summary>
public sealed class WebhookDelivery : BaseEntity, ITenantOwned
{
    private static readonly int[] RetryDelaysSeconds = [5, 30, 120, 600, 1800];

    public Guid TenantId { get; set; }
    public Guid EventId { get; private set; }
    public string EventType { get; private set; } = string.Empty;
    public Guid? ConversationId { get; private set; }
    public string CorrelationId { get; private set; } = string.Empty;
    public string IdempotencyKey { get; private set; } = string.Empty;
    public string TargetUrl { get; private set; } = string.Empty;
    public string PayloadJson { get; private set; } = string.Empty;

    public WebhookDeliveryStatus Status { get; private set; } = WebhookDeliveryStatus.Pending;
    public int AttemptCount { get; private set; }
    public int MaxAttempts { get; private set; } = 5;
    public int? LastHttpStatusCode { get; private set; }
    public int? LastLatencyMs { get; private set; }
    public string? LastError { get; private set; }
    public DateTime? NextRetryAtUtc { get; private set; }
    public DateTime? LastAttemptAtUtc { get; private set; }
    public DateTime? CompletedAtUtc { get; private set; }
    public int ReplayedCount { get; private set; }

    /// <summary>Someone is sending this delivery now. A claim that ended belonged to a process that stopped.</summary>
    public DateTime? ClaimedUntilUtc { get; private set; }

    private WebhookDelivery() { }

    public static Expression<Func<WebhookDelivery, bool>> IsDueAt(DateTime utcNow)
        => d => !d.IsDeleted
            && (d.Status == WebhookDeliveryStatus.Pending || d.Status == WebhookDeliveryStatus.Retrying)
            && d.NextRetryAtUtc != null
            && d.NextRetryAtUtc <= utcNow
            && (d.ClaimedUntilUtc == null || d.ClaimedUntilUtc <= utcNow);

    public static WebhookDelivery CreatePending(
        Guid developerTenantId,
        Guid eventId,
        string eventType,
        Guid? conversationId,
        string correlationId,
        string idempotencyKey,
        string targetUrl,
        string payloadJson,
        int maxAttempts,
        DateTime utcNow)
    {
        return new WebhookDelivery
        {
            TenantId = developerTenantId,
            EventId = eventId,
            EventType = eventType.Trim(),
            ConversationId = conversationId,
            CorrelationId = correlationId.Trim(),
            IdempotencyKey = idempotencyKey.Trim(),
            TargetUrl = targetUrl.Trim()[..Math.Min(targetUrl.Trim().Length, 500)],
            PayloadJson = payloadJson,
            Status = WebhookDeliveryStatus.Pending,
            AttemptCount = 0,
            MaxAttempts = Math.Clamp(maxAttempts, 1, 8),
            NextRetryAtUtc = utcNow,
            CreatedAtUtc = utcNow
        };
    }

    public void MarkSucceeded(int httpStatusCode, int latencyMs, DateTime utcNow)
    {
        AttemptCount++;
        ClaimedUntilUtc = null;
        LastHttpStatusCode = httpStatusCode;
        LastLatencyMs = Math.Max(0, latencyMs);
        LastError = null;
        LastAttemptAtUtc = utcNow;
        CompletedAtUtc = utcNow;
        NextRetryAtUtc = null;
        Status = WebhookDeliveryStatus.Succeeded;
        UpdatedAtUtc = utcNow;
    }

    public void MarkFailure(int? httpStatusCode, int latencyMs, string error, bool isRetryable, DateTime utcNow)
    {
        AttemptCount++;
        ClaimedUntilUtc = null;
        LastHttpStatusCode = httpStatusCode;
        LastLatencyMs = Math.Max(0, latencyMs);
        LastError = string.IsNullOrWhiteSpace(error) ? "Delivery failed" : error.Trim()[..Math.Min(error.Trim().Length, 1000)];
        LastAttemptAtUtc = utcNow;
        UpdatedAtUtc = utcNow;

        if (!isRetryable)
        {
            Status = WebhookDeliveryStatus.FailedPermanent;
            NextRetryAtUtc = null;
            CompletedAtUtc = utcNow;
            return;
        }

        if (AttemptCount >= MaxAttempts)
        {
            Status = WebhookDeliveryStatus.DeadLetter;
            NextRetryAtUtc = null;
            CompletedAtUtc = utcNow;
            return;
        }

        var delayIndex = Math.Min(AttemptCount - 1, RetryDelaysSeconds.Length - 1);
        Status = WebhookDeliveryStatus.Retrying;
        NextRetryAtUtc = utcNow.AddSeconds(RetryDelaysSeconds[delayIndex]);
    }

    public void QueueReplay(DateTime utcNow)
    {
        ReplayedCount++;
        AttemptCount = 0;
        Status = WebhookDeliveryStatus.Pending;
        NextRetryAtUtc = utcNow;
        CompletedAtUtc = null;
        UpdatedAtUtc = utcNow;
    }
}

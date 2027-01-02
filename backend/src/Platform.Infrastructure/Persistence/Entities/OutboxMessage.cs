namespace Platform.Infrastructure.Persistence.Entities;

public enum OutboxMessageStatus : byte
{
    Pending = 1,
    Processing = 2,
    Processed = 3,
    Failed = 4,
    DeadLetter = 5
}

public sealed class OutboxMessage
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid? TenantId { get; private set; }
    public string EventType { get; private set; } = string.Empty;
    public string PayloadJson { get; private set; } = string.Empty;
    public string CorrelationId { get; private set; } = string.Empty;
    public DateTime OccurredAtUtc { get; private set; }
    public DateTime? ProcessedAtUtc { get; private set; }
    public int RetryCount { get; private set; }
    public DateTime? NextRetryAtUtc { get; private set; }
    public string? LastError { get; private set; }
    public OutboxMessageStatus Status { get; private set; } = OutboxMessageStatus.Pending;

    private OutboxMessage() { }

    public static OutboxMessage Create(
        Guid id,
        Guid? tenantId,
        string eventType,
        string payloadJson,
        string correlationId,
        DateTime occurredAtUtc) => new()
        {
            Id = id,
            TenantId = tenantId,
            EventType = eventType,
            PayloadJson = payloadJson,
            CorrelationId = correlationId,
            OccurredAtUtc = occurredAtUtc,
            Status = OutboxMessageStatus.Pending
        };

    /// <summary>Mirrors a claim that was already won in the database.</summary>
    public void MarkClaimed(DateTime leaseEndsAtUtc)
    {
        Status = OutboxMessageStatus.Processing;
        NextRetryAtUtc = leaseEndsAtUtc;
    }

    public void MarkProcessed(DateTime utcNow)
    {
        Status = OutboxMessageStatus.Processed;
        ProcessedAtUtc = utcNow;
        NextRetryAtUtc = null;
        LastError = null;
    }

    public void RecordFailure(string error, DateTime? nextRetryAtUtc, bool moveToDeadLetter)
    {
        RetryCount++;
        LastError = error.Length > 2000 ? error[..2000] : error;
        NextRetryAtUtc = nextRetryAtUtc;
        Status = moveToDeadLetter ? OutboxMessageStatus.DeadLetter : OutboxMessageStatus.Failed;
    }
}

using Platform.Shared.Abstractions;

namespace Platform.Shared.Auditing;

public enum AuditOperationResult : byte
{
    Success = 1,
    Failure = 2,
    Denied = 3
}

public sealed record AuditEntry(
    string Action,
    string EntityType,
    string EntityId,
    string? PreviousValuesJson = null,
    string? NewValuesJson = null,
    AuditOperationResult OperationResult = AuditOperationResult.Success,
    string? IpAddress = null,
    Guid? OverrideTenantId = null,
    ActorType? OverrideActorType = null);

public interface IAuditWriter
{
    Task WriteAsync(AuditEntry entry, CancellationToken cancellationToken = default);
}

public interface IDomainEvent
{
    Guid EventId { get; }
    string EventType { get; }
    DateTime OccurredAtUtc { get; }
}

public interface IOutboxPublisher
{
    Task EnqueueAsync(IDomainEvent domainEvent, Guid? tenantId = null, CancellationToken cancellationToken = default);
}

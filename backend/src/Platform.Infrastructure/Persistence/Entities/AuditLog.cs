using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;

namespace Platform.Infrastructure.Persistence.Entities;

/// <summary>
/// Strictly Append-Only Audit Log (BR-18). Modifications and deletions are blocked
/// both in EF Core interceptor and via SQL Server trigger + least-privilege permissions.
/// </summary>
public sealed class AuditLog
{
    public long Id { get; private set; }
    public Guid? UserId { get; private set; }
    public Guid? TenantId { get; private set; }
    public ActorType ActorType { get; private set; }
    public string Action { get; private set; } = string.Empty;
    public string EntityType { get; private set; } = string.Empty;
    public string EntityId { get; private set; } = string.Empty;
    public string? PreviousValuesJson { get; private set; }
    public string? NewValuesJson { get; private set; }
    public DateTime TimestampUtc { get; private set; }
    public string? IpAddress { get; private set; }
    public string CorrelationId { get; private set; } = string.Empty;
    public AuditOperationResult OperationResult { get; private set; }

    private AuditLog() { }

    public static AuditLog Create(
        Guid? userId,
        Guid? tenantId,
        ActorType actorType,
        string action,
        string entityType,
        string entityId,
        string? previousValuesJson,
        string? newValuesJson,
        DateTime timestampUtc,
        string? ipAddress,
        string correlationId,
        AuditOperationResult operationResult)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(action);
        ArgumentException.ThrowIfNullOrWhiteSpace(entityType);
        ArgumentException.ThrowIfNullOrWhiteSpace(entityId);
        ArgumentException.ThrowIfNullOrWhiteSpace(correlationId);

        return new AuditLog
        {
            UserId = userId,
            TenantId = tenantId,
            ActorType = actorType,
            Action = action.Trim(),
            EntityType = entityType.Trim(),
            EntityId = entityId.Trim(),
            PreviousValuesJson = previousValuesJson,
            NewValuesJson = newValuesJson,
            TimestampUtc = timestampUtc,
            IpAddress = ipAddress,
            CorrelationId = correlationId.Trim(),
            OperationResult = operationResult
        };
    }
}

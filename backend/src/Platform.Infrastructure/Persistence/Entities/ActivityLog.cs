using Platform.Shared.Abstractions;
using Platform.Shared.Entities;

namespace Platform.Infrastructure.Persistence.Entities;

/// <summary>
/// Operational timeline log separated from immutable AuditLogs (PART 22).
/// </summary>
public sealed class ActivityLog : ITenantOwned
{
    public long Id { get; private set; }
    public Guid TenantId { get; set; }
    public Guid? UserId { get; private set; }
    public ActorType ActorType { get; private set; }
    public string ActivityType { get; private set; } = string.Empty;
    public string EntityType { get; private set; } = string.Empty;
    public string EntityId { get; private set; } = string.Empty;
    public string Summary { get; private set; } = string.Empty;
    public string? MetadataJson { get; private set; }
    public DateTime OccurredAtUtc { get; private set; }

    private ActivityLog() { }

    public static ActivityLog Create(
        Guid tenantId,
        Guid? userId,
        ActorType actorType,
        string activityType,
        string entityType,
        string entityId,
        string summary,
        DateTime occurredAtUtc,
        string? metadataJson = null) => new()
        {
            TenantId = tenantId,
            UserId = userId,
            ActorType = actorType,
            ActivityType = activityType,
            EntityType = entityType,
            EntityId = entityId,
            Summary = summary,
            OccurredAtUtc = occurredAtUtc,
            MetadataJson = metadataJson
        };
}

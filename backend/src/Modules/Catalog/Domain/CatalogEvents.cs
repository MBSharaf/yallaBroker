using Platform.Shared.Auditing;

namespace Platform.Modules.Catalog.Domain;

/// <summary>Outbox domain event consumed by Notifications fan-out with full Dual-VIP &amp; SummaryOnly safety.</summary>
public sealed record ProjectUpdatedEvent(
    Guid EventId,
    DateTime OccurredAtUtc,
    Guid ProjectId,
    string Change,
    int UnitCount,
    Guid? UnitId = null) : IDomainEvent
{
    public string EventType => "catalog.project.updated";
}

using Platform.Shared.Auditing;

namespace Platform.Modules.Catalog.Domain;

/// <summary>Waits in the outbox for the followers' notifications of Phase 10.</summary>
public sealed record ProjectUpdatedEvent(Guid EventId, DateTime OccurredAtUtc, Guid ProjectId, string Change, int UnitCount) : IDomainEvent
{
    public string EventType => "catalog.project.updated";
}

using Platform.Shared.Auditing;

namespace Platform.Modules.Catalog.Domain;

/// <summary>Outbox domain event consumed by Notifications fan-out with full Dual-VIP &amp; SummaryOnly safety.</summary>
/// <param name="UnitIds">The units of a change to many units at once, so that brokers hear about the unit of their client.</param>
/// <param name="NewStatus">The new <see cref="UnitStatus"/> when the change is "status".</param>
/// <param name="OnlyBrokersWithClients">Followers already get another message about the same work.</param>
public sealed record ProjectUpdatedEvent(
    Guid EventId,
    DateTime OccurredAtUtc,
    Guid ProjectId,
    string Change,
    int UnitCount,
    Guid? UnitId = null,
    IReadOnlyList<Guid>? UnitIds = null,
    byte? NewStatus = null,
    bool OnlyBrokersWithClients = false) : IDomainEvent
{
    public string EventType => "catalog.project.updated";
}

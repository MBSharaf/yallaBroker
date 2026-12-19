using System.Text.Json;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;

namespace Platform.Infrastructure.Services;

public sealed class OutboxPublisher(
    PlatformDbContext dbContext,
    ITenantContext tenantContext) : IOutboxPublisher
{
    private static readonly JsonSerializerOptions SerializerOptions = new(JsonSerializerDefaults.Web);

    public async Task EnqueueAsync(
        IDomainEvent domainEvent,
        Guid? tenantId = null,
        CancellationToken cancellationToken = default)
    {
        var payload = JsonSerializer.Serialize(domainEvent, domainEvent.GetType(), SerializerOptions);
        var message = OutboxMessage.Create(
            id: domainEvent.EventId,
            tenantId: tenantId ?? tenantContext.TenantId,
            eventType: domainEvent.EventType,
            payloadJson: payload,
            correlationId: tenantContext.CorrelationId,
            occurredAtUtc: domainEvent.OccurredAtUtc);

        await dbContext.OutboxMessages.AddAsync(message, cancellationToken);
    }
}

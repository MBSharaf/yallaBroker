using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;

namespace Platform.Infrastructure.Services;

public sealed class AuditWriter(
    PlatformDbContext dbContext,
    ITenantContext tenantContext,
    IDateTimeProvider dateTimeProvider) : IAuditWriter
{
    public async Task WriteAsync(AuditEntry entry, CancellationToken cancellationToken = default)
    {
        var auditLog = AuditLog.Create(
            userId: tenantContext.UserId,
            tenantId: entry.OverrideTenantId ?? tenantContext.TenantId,
            actorType: entry.OverrideActorType ?? tenantContext.ActorType,
            action: entry.Action,
            entityType: entry.EntityType,
            entityId: entry.EntityId,
            previousValuesJson: entry.PreviousValuesJson,
            newValuesJson: entry.NewValuesJson,
            timestampUtc: dateTimeProvider.UtcNow,
            ipAddress: entry.IpAddress,
            correlationId: tenantContext.CorrelationId,
            operationResult: entry.OperationResult);

        await dbContext.AuditLogs.AddAsync(auditLog, cancellationToken);
    }
}

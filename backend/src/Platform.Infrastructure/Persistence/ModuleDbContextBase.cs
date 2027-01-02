using System.Linq.Expressions;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Entities;

namespace Platform.Infrastructure.Persistence;

/// <summary>
/// Shared EF Core 10 DbContext base for every Modular Monolith module.
/// Enforces Layer 1 Defense-in-Depth Global Query Filters (Soft Delete + Single/Bilateral Tenant Isolation)
/// and maps shared AuditLogs / ActivityLogs / OutboxMessages (excluded from module migrations)
/// so each module commits business entities + audit + outbox in one atomic SQL Server transaction.
/// </summary>
public abstract class ModuleDbContextBase(
    DbContextOptions options,
    ITenantContext tenantContext) : DbContext(options)
{
    private static readonly JsonSerializerOptions OutboxJsonOptions = new(JsonSerializerDefaults.Web);

    public ITenantContext TenantContext => tenantContext;

    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<ActivityLog> ActivityLogs => Set<ActivityLog>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();

    public void AddAuditEntry(IDateTimeProvider clock, AuditEntry entry, Guid? overrideUserId = null)
    {
        var auditLog = AuditLog.Create(
            userId: overrideUserId ?? tenantContext.UserId,
            tenantId: entry.OverrideTenantId ?? tenantContext.TenantId,
            actorType: entry.OverrideActorType ?? tenantContext.ActorType,
            action: entry.Action,
            entityType: entry.EntityType,
            entityId: entry.EntityId,
            previousValuesJson: entry.PreviousValuesJson,
            newValuesJson: entry.NewValuesJson,
            timestampUtc: clock.UtcNow,
            ipAddress: entry.IpAddress,
            correlationId: tenantContext.CorrelationId,
            operationResult: entry.OperationResult);

        AuditLogs.Add(auditLog);
    }

    public void AddOutboxEvent(IDomainEvent domainEvent, Guid? tenantId = null)
    {
        var payload = JsonSerializer.Serialize(domainEvent, domainEvent.GetType(), OutboxJsonOptions);
        var message = OutboxMessage.Create(
            id: domainEvent.EventId,
            tenantId: tenantId ?? tenantContext.TenantId,
            eventType: domainEvent.EventType,
            payloadJson: payload,
            correlationId: tenantContext.CorrelationId,
            occurredAtUtc: domainEvent.OccurredAtUtc);

        OutboxMessages.Add(message);
    }

    protected void ConfigureSharedFoundationTables(ModelBuilder modelBuilder, bool excludeFromMigrations)
    {
        var isSqlServer = Database.IsSqlServer();

        modelBuilder.Entity<AuditLog>(entity =>
        {
            entity.ToTable("AuditLogs", isSqlServer ? "aud" : null, t =>
            {
                if (excludeFromMigrations)
                {
                    t.ExcludeFromMigrations();
                }
            });
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).ValueGeneratedOnAdd();
            entity.Property(x => x.Action).HasMaxLength(150).IsRequired();
            entity.Property(x => x.EntityType).HasMaxLength(120).IsRequired();
            entity.Property(x => x.EntityId).HasMaxLength(100).IsRequired();
            entity.Property(x => x.IpAddress).HasMaxLength(64);
            entity.Property(x => x.CorrelationId).HasMaxLength(100).IsRequired();
            entity.Property(x => x.TimestampUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");

            entity.HasIndex(x => new { x.TenantId, x.TimestampUtc })
                .HasDatabaseName("IX_AuditLogs_TenantId_TimestampUtc");
            entity.HasIndex(x => x.CorrelationId)
                .HasDatabaseName("IX_AuditLogs_CorrelationId");
        });

        modelBuilder.Entity<ActivityLog>(entity =>
        {
            entity.ToTable("ActivityLogs", isSqlServer ? "aud" : null, t =>
            {
                if (excludeFromMigrations)
                {
                    t.ExcludeFromMigrations();
                }
            });
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).ValueGeneratedOnAdd();
            entity.Property(x => x.ActivityType).HasMaxLength(120).IsRequired();
            entity.Property(x => x.EntityType).HasMaxLength(120).IsRequired();
            entity.Property(x => x.EntityId).HasMaxLength(100).IsRequired();
            entity.Property(x => x.Summary).HasMaxLength(500).IsRequired();
            entity.Property(x => x.OccurredAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");

            entity.HasIndex(x => new { x.TenantId, x.OccurredAtUtc })
                .HasDatabaseName("IX_ActivityLogs_TenantId_OccurredAtUtc");
        });

        modelBuilder.Entity<OutboxMessage>(entity =>
        {
            entity.ToTable("OutboxMessages", isSqlServer ? "core" : null, t =>
            {
                if (excludeFromMigrations)
                {
                    t.ExcludeFromMigrations();
                }
            });
            entity.HasKey(x => x.Id);
            entity.Property(x => x.EventType).HasMaxLength(150).IsRequired();
            entity.Property(x => x.CorrelationId).HasMaxLength(100).IsRequired();
            entity.Property(x => x.LastError).HasMaxLength(2000);
            entity.Property(x => x.OccurredAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");
            entity.Property(x => x.ProcessedAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");
            entity.Property(x => x.NextRetryAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");

            entity.HasIndex(x => new { x.Status, x.NextRetryAtUtc, x.OccurredAtUtc })
                .HasDatabaseName("IX_OutboxMessages_Status_NextRetry_OccurredAt");

            // Only the dispatcher reads by this index, and it uses the context that owns the table.
            if (!excludeFromMigrations)
            {
                // It looks here every second, so the index holds only the events that still wait, with all that the question needs.
                var waiting = entity.HasIndex(x => new { x.EventType, x.OccurredAtUtc })
                    .HasFilter(isSqlServer ? "[Status] <> 3 AND [Status] <> 5" : "\"Status\" <> 3 AND \"Status\" <> 5")
                    .HasDatabaseName("IX_OutboxMessages_Waiting_EventType_OccurredAt");
                if (isSqlServer)
                {
                    waiting.IncludeProperties(x => new { x.Status, x.NextRetryAtUtc });
                }
            }
        });
    }

    /// <summary>
    /// Writes the bypass into the SQL as 0 or 1. As a parameter, SQL Server keeps one plan that must fit both values,
    /// and that plan reads the whole table for every caller instead of the rows of one company.
    /// </summary>
    private static Expression BypassAsLiteral(Expression tenantContext)
        => Expression.Call(typeof(EF), nameof(EF.Constant), [typeof(bool)], Expression.Property(tenantContext, nameof(ITenantContext.IsSystemBypass)));

    protected void ApplyGlobalFilters(ModelBuilder modelBuilder)
    {
        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            var clrType = entityType.ClrType;
            var isSoftDeletable = typeof(ISoftDeletable).IsAssignableFrom(clrType);
            var isTenantOwned = typeof(ITenantOwned).IsAssignableFrom(clrType);
            var isBilateral = typeof(IBilateralTenantOwned).IsAssignableFrom(clrType);

            if (!isSoftDeletable && !isTenantOwned && !isBilateral)
            {
                continue;
            }

            var parameter = Expression.Parameter(clrType, "e");
            Expression? combined = null;

            if (isSoftDeletable)
            {
                var isDeletedProp = Expression.Property(parameter, nameof(ISoftDeletable.IsDeleted));
                combined = Expression.Equal(isDeletedProp, Expression.Constant(false));
            }

            if (isTenantOwned)
            {
                var dbContextRef = Expression.Constant(this);
                var tenantCtxProp = Expression.Property(dbContextRef, nameof(TenantContext));
                var bypassProp = BypassAsLiteral(tenantCtxProp);
                var currentTenantProp = Expression.Property(tenantCtxProp, nameof(ITenantContext.TenantId));
                var entityTenantProp = Expression.Property(parameter, nameof(ITenantOwned.TenantId));

                var entityTenantNullable = Expression.Convert(entityTenantProp, typeof(Guid?));
                var tenantMatches = Expression.AndAlso(
                    Expression.NotEqual(currentTenantProp, Expression.Constant(null, typeof(Guid?))),
                    Expression.Equal(entityTenantNullable, currentTenantProp));

                var tenantFilter = Expression.OrElse(bypassProp, tenantMatches);
                combined = combined is null ? tenantFilter : Expression.AndAlso(combined, tenantFilter);
            }

            if (isBilateral)
            {
                var dbContextRef = Expression.Constant(this);
                var tenantCtxProp = Expression.Property(dbContextRef, nameof(TenantContext));
                var bypassProp = BypassAsLiteral(tenantCtxProp);
                var currentTenantProp = Expression.Property(tenantCtxProp, nameof(ITenantContext.TenantId));
                var devTenantProp = Expression.Convert(
                    Expression.Property(parameter, nameof(IBilateralTenantOwned.DeveloperTenantId)),
                    typeof(Guid?));
                var brokTenantProp = Expression.Convert(
                    Expression.Property(parameter, nameof(IBilateralTenantOwned.BrokerageTenantId)),
                    typeof(Guid?));

                var bilateralMatch = Expression.AndAlso(
                    Expression.NotEqual(currentTenantProp, Expression.Constant(null, typeof(Guid?))),
                    Expression.OrElse(
                        Expression.Equal(devTenantProp, currentTenantProp),
                        Expression.Equal(brokTenantProp, currentTenantProp)));

                var bilateralFilter = Expression.OrElse(bypassProp, bilateralMatch);
                combined = combined is null ? bilateralFilter : Expression.AndAlso(combined, bilateralFilter);
            }

            if (combined is not null)
            {
                var lambda = Expression.Lambda(combined, parameter);
                modelBuilder.Entity(clrType).HasQueryFilter(lambda);
            }
        }
    }
}

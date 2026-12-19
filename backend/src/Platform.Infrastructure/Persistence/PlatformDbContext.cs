using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Abstractions;
using Platform.Shared.Entities;
using Platform.Shared.Security;

namespace Platform.Infrastructure.Persistence;

public sealed class PlatformDbContext(
    DbContextOptions<PlatformDbContext> options,
    ITenantContext tenantContext) : DbContext(options)
{
    public ITenantContext TenantContext => tenantContext;

    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<ActivityLog> ActivityLogs => Set<ActivityLog>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();
    public DbSet<PlatformSetting> PlatformSettings => Set<PlatformSetting>();
    public DbSet<TenantSetting> TenantSettings => Set<TenantSetting>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        var isSqlServer = Database.IsSqlServer();

        ConfigureAuditLogs(modelBuilder, isSqlServer);
        ConfigureActivityLogs(modelBuilder, isSqlServer);
        ConfigureOutboxMessages(modelBuilder, isSqlServer);
        ConfigurePlatformSettings(modelBuilder, isSqlServer);
        ConfigureTenantSettings(modelBuilder, isSqlServer);

        ApplyGlobalFilters(modelBuilder);
    }

    private static void ConfigureAuditLogs(ModelBuilder modelBuilder, bool isSqlServer)
    {
        modelBuilder.Entity<AuditLog>(entity =>
        {
            entity.ToTable("AuditLogs", isSqlServer ? "aud" : null);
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
    }

    private static void ConfigureActivityLogs(ModelBuilder modelBuilder, bool isSqlServer)
    {
        modelBuilder.Entity<ActivityLog>(entity =>
        {
            entity.ToTable("ActivityLogs", isSqlServer ? "aud" : null);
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
    }

    private static void ConfigureOutboxMessages(ModelBuilder modelBuilder, bool isSqlServer)
    {
        modelBuilder.Entity<OutboxMessage>(entity =>
        {
            entity.ToTable("OutboxMessages", isSqlServer ? "core" : null);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.EventType).HasMaxLength(150).IsRequired();
            entity.Property(x => x.CorrelationId).HasMaxLength(100).IsRequired();
            entity.Property(x => x.LastError).HasMaxLength(2000);
            entity.Property(x => x.OccurredAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");
            entity.Property(x => x.ProcessedAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");
            entity.Property(x => x.NextRetryAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");

            entity.HasIndex(x => new { x.Status, x.NextRetryAtUtc, x.OccurredAtUtc })
                .HasDatabaseName("IX_OutboxMessages_Status_NextRetry_OccurredAt");
        });
    }

    private static void ConfigurePlatformSettings(ModelBuilder modelBuilder, bool isSqlServer)
    {
        modelBuilder.Entity<PlatformSetting>(entity =>
        {
            entity.ToTable("PlatformSettings", isSqlServer ? "adm" : null);
            entity.HasKey(x => x.Key);
            entity.Property(x => x.Key).HasMaxLength(120);
            entity.Property(x => x.Value).HasMaxLength(1000).IsRequired();
            entity.Property(x => x.Description).HasMaxLength(500).IsRequired();
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");

            if (isSqlServer)
            {
                entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            }
            else
            {
                entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });
            }

            entity.HasData(
                new
                {
                    Key = PlatformSettingKeys.DailySponsoredPushLimit,
                    Value = "1",
                    Description = "Maximum Sponsored Launch Boost push notifications allowed platform-wide per UTC day (Anti-Spam).",
                    UpdatedAtUtc = new DateTime(2026, 12, 19, 0, 0, 0, DateTimeKind.Utc),
                    UpdatedByUserId = (Guid?)null
                },
                new
                {
                    Key = PlatformSettingKeys.DefaultEarlyAccessHours,
                    Value = "48",
                    Description = "Default duration in hours for Platform VIP Early Access exclusivity before automatic Public transition.",
                    UpdatedAtUtc = new DateTime(2026, 12, 19, 0, 0, 0, DateTimeKind.Utc),
                    UpdatedByUserId = (Guid?)null
                });
        });
    }

    private static void ConfigureTenantSettings(ModelBuilder modelBuilder, bool isSqlServer)
    {
        modelBuilder.Entity<TenantSetting>(entity =>
        {
            entity.ToTable("TenantSettings", isSqlServer ? "core" : null);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Key).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Value).HasMaxLength(2000).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");
            entity.Property(x => x.DeletedAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");

            if (isSqlServer)
            {
                entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            }
            else
            {
                entity.Property(x => x.RowVersion).IsConcurrencyToken();
            }

            // Composite index leading with TenantId for SQL Server RLS Index Seek performance
            var uniqueIndex = entity.HasIndex(x => new { x.TenantId, x.Key })
                .IsUnique()
                .HasDatabaseName("UQ_TenantSettings_TenantId_Key");

            if (isSqlServer)
            {
                uniqueIndex.HasFilter("[IsDeleted] = 0");
            }
            else
            {
                uniqueIndex.HasFilter("\"IsDeleted\" = 0");
            }
        });
    }

    /// <summary>
    /// Layer 1 Defense-in-Depth Global Query Filters for Soft Delete and Multi-Tenant Isolation.
    /// Layer 2 is enforced natively inside Microsoft SQL Server via Row-Level Security (RLS).
    /// </summary>
    private void ApplyGlobalFilters(ModelBuilder modelBuilder)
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
                var bypassProp = Expression.Property(tenantCtxProp, nameof(ITenantContext.IsSystemBypass));
                var currentTenantProp = Expression.Property(tenantCtxProp, nameof(ITenantContext.TenantId));
                var entityTenantProp = Expression.Property(parameter, nameof(ITenantOwned.TenantId));

                var tenantMatches = Expression.AndAlso(
                    Expression.Property(currentTenantProp, nameof(Nullable<Guid>.HasValue)),
                    Expression.Equal(
                        entityTenantProp,
                        Expression.Property(currentTenantProp, nameof(Nullable<Guid>.Value))));

                var tenantFilter = Expression.OrElse(bypassProp, tenantMatches);
                combined = combined is null ? tenantFilter : Expression.AndAlso(combined, tenantFilter);
            }

            if (isBilateral)
            {
                var dbContextRef = Expression.Constant(this);
                var tenantCtxProp = Expression.Property(dbContextRef, nameof(TenantContext));
                var bypassProp = Expression.Property(tenantCtxProp, nameof(ITenantContext.IsSystemBypass));
                var currentTenantProp = Expression.Property(tenantCtxProp, nameof(ITenantContext.TenantId));
                var devTenantProp = Expression.Property(parameter, nameof(IBilateralTenantOwned.DeveloperTenantId));
                var brokTenantProp = Expression.Property(parameter, nameof(IBilateralTenantOwned.BrokerageTenantId));

                var currentVal = Expression.Property(currentTenantProp, nameof(Nullable<Guid>.Value));
                var bilateralMatch = Expression.AndAlso(
                    Expression.Property(currentTenantProp, nameof(Nullable<Guid>.HasValue)),
                    Expression.OrElse(
                        Expression.Equal(devTenantProp, currentVal),
                        Expression.Equal(brokTenantProp, currentVal)));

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

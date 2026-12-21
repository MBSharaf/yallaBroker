using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence.Configurations;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Infrastructure.Pricing.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;

namespace Platform.Infrastructure.Persistence;

public sealed class PlatformDbContext(
    DbContextOptions<PlatformDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public DbSet<PlatformSetting> PlatformSettings => Set<PlatformSetting>();
    public DbSet<TenantSetting> TenantSettings => Set<TenantSetting>();
    public DbSet<SubscriptionPlan> SubscriptionPlans => Set<SubscriptionPlan>();
    public DbSet<PlanPrice> PlanPrices => Set<PlanPrice>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        var isSqlServer = Database.IsSqlServer();

        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: false);
        ConfigurePlatformSettings(modelBuilder, isSqlServer);
        ConfigureTenantSettings(modelBuilder, isSqlServer);
        modelBuilder.ApplyConfiguration(new SubscriptionPlanConfiguration(isSqlServer));
        modelBuilder.ApplyConfiguration(new PlanPriceConfiguration(isSqlServer));

        ApplyGlobalFilters(modelBuilder);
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
}

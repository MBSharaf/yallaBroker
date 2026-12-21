using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Brokerage.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Brokerage.Persistence;

public sealed class BrokerageDbContext(
    DbContextOptions<BrokerageDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public DbSet<BrokerageProfile> BrokerageProfiles => Set<BrokerageProfile>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        var sql = Database.IsSqlServer();
        var schema = sql ? "brk" : null;
        var dt = sql ? "datetime2(3)" : "TEXT";

        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);

        modelBuilder.Entity<BrokerageProfile>(entity =>
        {
            entity.ToTable("BrokerageProfiles", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.About).HasMaxLength(2000);
            entity.Property(x => x.Website).HasMaxLength(300);
            entity.Property(x => x.Phone).HasMaxLength(40);
            entity.Property(x => x.Email).HasMaxLength(200);
            entity.Property(x => x.City).HasMaxLength(120);
            entity.Property(x => x.Specialization).HasMaxLength(200);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql)
            {
                entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            }
            else
            {
                entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });
            }

            var uniqueTenant = entity.HasIndex(x => x.TenantId)
                .IsUnique()
                .HasDatabaseName("UQ_BrokerageProfiles_TenantId");
            uniqueTenant.HasFilter(sql ? "[IsDeleted] = 0" : "\"IsDeleted\" = 0");
        });

        ApplyGlobalFilters(modelBuilder);
    }
}

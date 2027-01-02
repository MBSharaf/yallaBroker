using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Entities;

namespace Platform.Modules.Catalog.Persistence;

/// <summary>Columns that the database fills and the entity does not show.</summary>
public static class UnitColumns
{
    public const string ChangedAtUtc = "ChangedAtUtc";
}

public sealed class CatalogDbContext(
    DbContextOptions<CatalogDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public const string Schema = "cat";

    public DbSet<CompanyProfile> CompanyProfiles => Set<CompanyProfile>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<Unit> Units => Set<Unit>();
    public DbSet<UnitPriceChange> UnitPriceHistory => Set<UnitPriceChange>();
    public DbSet<PriceRule> PriceRules => Set<PriceRule>();
    public DbSet<PriceApproval> PriceApprovals => Set<PriceApproval>();
    public DbSet<UnitStatusChange> UnitStatusHistory => Set<UnitStatusChange>();
    public DbSet<VipPartner> VipPartners => Set<VipPartner>();
    public DbSet<VisibilityGrant> VisibilityGrants => Set<VisibilityGrant>();
    public DbSet<CatalogAsset> CatalogAssets => Set<CatalogAsset>();
    public DbSet<DrawingPage> DrawingPages => Set<DrawingPage>();
    public DbSet<Post> Posts => Set<Post>();
    public DbSet<UnitOffer> UnitOffers => Set<UnitOffer>();
    public DbSet<PriceSheetImport> PriceSheetImports => Set<PriceSheetImport>();
    public DbSet<PriceSheetImportRow> PriceSheetImportRows => Set<PriceSheetImportRow>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);
        const string notDeleted = "[IsDeleted] = 0";
        var sql = Database.IsSqlServer();

        modelBuilder.Entity<CompanyProfile>(entity =>
        {
            Map(entity, "CompanyProfiles");
            entity.Property(x => x.About).HasMaxLength(2000);
            entity.Property(x => x.Website).HasMaxLength(300);
            entity.Property(x => x.Phone).HasMaxLength(50);
            entity.Property(x => x.Email).HasMaxLength(256);
            entity.HasIndex(x => x.TenantId).IsUnique().HasFilter(notDeleted);
        });

        modelBuilder.Entity<Project>(entity =>
        {
            Map(entity, "Projects");
            entity.Property(x => x.Name).HasMaxLength(200);
            entity.Property(x => x.City).HasMaxLength(100);
            entity.Property(x => x.District).HasMaxLength(100);
            entity.Property(x => x.Description).HasMaxLength(4000);
            entity.Property(x => x.Facilities).HasMaxLength(1000);
            entity.Property(x => x.HiddenReason).HasMaxLength(500);
            entity.Property(x => x.DownPaymentPercent).HasPrecision(5, 2);
            entity.HasIndex(x => new { x.TenantId, x.Name }).IsUnique().HasFilter(notDeleted);
            entity.HasIndex(x => new { x.Status, x.VisibilityMode });
        });

        modelBuilder.Entity<Unit>(entity =>
        {
            Map(entity, "Units");
            entity.Property(x => x.Code).HasMaxLength(50);
            entity.Property(x => x.AreaSqm).HasPrecision(10, 2);
            entity.Property(x => x.Floor).HasMaxLength(50);
            entity.Property(x => x.View).HasMaxLength(100);
            entity.Property(x => x.Finishing).HasMaxLength(100);
            entity.Property(x => x.Price).HasPrecision(18, 2);
            entity.Property(x => x.DownPayment).HasPrecision(18, 2);
            entity.Property(x => x.CommissionPercent).HasPrecision(5, 2);
            entity.Property(x => x.Phase).HasMaxLength(100);
            entity.Property(x => x.Building).HasMaxLength(50);
            entity.Property(x => x.ModelCode).HasMaxLength(50);
            entity.Property(x => x.FloorPosition).HasMaxLength(50);
            entity.Property(x => x.Facing).HasMaxLength(50);
            entity.Property(x => x.OutdoorAreaSqm).HasPrecision(10, 2);
            entity.Property(x => x.MaintenanceDeposit).HasPrecision(18, 2);
            entity.Property(x => x.DeliveryPayment).HasPrecision(18, 2);
            entity.Property(x => x.CurrencyCode).HasMaxLength(3).IsFixedLength();
            entity.Property(x => x.Description).HasMaxLength(2000);
            entity.HasOne(x => x.Project).WithMany().HasForeignKey(x => x.ProjectId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.TenantId, x.ProjectId, x.Code }).IsUnique().HasFilter(notDeleted).HasDatabaseName("UQ_Units_Tenant_Project_Code");
            entity.HasIndex(x => new { x.TenantId, x.Status, x.VisibilityMode, x.Price }).HasDatabaseName("IX_Units_Search");
            entity.HasIndex(x => x.EarlyAccessEndsAtUtc).HasFilter("[VisibilityMode] = 4").HasDatabaseName("IX_Units_EarlyAccess");

            // The marketplace shows the units that changed last first. In this order, and with all that its filters ask for,
            // the first page is found without sorting the whole market.
            entity.Property<DateTime>(UnitColumns.ChangedAtUtc).HasColumnType(sql ? "datetime2(3)" : "TEXT")
                .HasComputedColumnSql(sql ? "COALESCE([UpdatedAtUtc], [CreatedAtUtc])" : "COALESCE(\"UpdatedAtUtc\", \"CreatedAtUtc\")", stored: true);
            var market = entity.HasIndex(UnitColumns.ChangedAtUtc, nameof(Unit.Id)).IsDescending(true, false).HasDatabaseName("IX_Units_Market");
            if (sql)
            {
                market.IncludeProperties(
                    nameof(Unit.ProjectId), nameof(Unit.TenantId), nameof(Unit.Code), nameof(Unit.Type), nameof(Unit.AreaSqm), nameof(Unit.Bedrooms),
                    nameof(Unit.Price), nameof(Unit.Status), nameof(Unit.VisibilityMode), nameof(Unit.EarlyAccessEndsAtUtc), nameof(Unit.IsDeleted));
            }
        });

        modelBuilder.Entity<UnitPriceChange>(entity =>
        {
            Map(entity, "UnitPriceHistory");
            entity.Property(x => x.OldPrice).HasPrecision(18, 2);
            entity.Property(x => x.NewPrice).HasPrecision(18, 2);
            entity.HasOne<Unit>().WithMany().HasForeignKey(x => x.UnitId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.TenantId, x.ChangedAtUtc });
        });

        modelBuilder.Entity<UnitStatusChange>(entity =>
        {
            Map(entity, "UnitStatusHistory");
            entity.HasOne<Unit>().WithMany().HasForeignKey(x => x.UnitId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.TenantId, x.ChangedAtUtc });
        });

        modelBuilder.Entity<VipPartner>(entity =>
        {
            Map(entity, "DeveloperPrivateVipPartners");
            entity.HasIndex(x => new { x.TenantId, x.BrokerageTenantId }).IsUnique().HasDatabaseName("UQ_DevPrivateVip");
        });

        modelBuilder.Entity<VisibilityGrant>(entity =>
        {
            Map(entity, "InventoryVisibilityGrants");
            entity.HasIndex(x => new { x.TenantId, x.TargetKind, x.TargetId, x.BrokerageTenantId })
                .IsUnique()
                .HasDatabaseName("UQ_InventoryVisibilityGrants");
            entity.HasIndex(x => new { x.TenantId, x.BrokerageTenantId });
        });

        modelBuilder.Entity<CatalogAsset>(entity =>
        {
            Map(entity, "CatalogAssets");
            entity.Property(x => x.FileName).HasMaxLength(260);
            entity.Property(x => x.StorageKey).HasMaxLength(500);
            entity.Property(x => x.ExternalUrl).HasMaxLength(PhotoLinks.MaxLength);
            entity.Property(x => x.ContentType).HasMaxLength(100);
            entity.HasIndex(x => new { x.TenantId, x.OwnerKind, x.OwnerId, x.SortOrder });
            // A brokerage reads the photos of many developers at once, so it has no one company to look under.
            entity.HasIndex(x => new { x.OwnerKind, x.OwnerId, x.SortOrder }).HasFilter(notDeleted).HasDatabaseName("IX_CatalogAssets_Owner");
            entity.HasIndex(x => x.StorageKey).IsUnique().HasFilter(notDeleted);
        });

        modelBuilder.Entity<DrawingPage>(entity =>
        {
            Map(entity, "DrawingPages");
            entity.Property(x => x.FileName).HasMaxLength(260);
            entity.Property(x => x.StorageKey).HasMaxLength(500);
            entity.Property(x => x.PageText).HasMaxLength(DrawingPage.MaxTextLength);
            entity.Property(x => x.Error).HasMaxLength(DrawingPage.MaxErrorLength);
            entity.HasOne<Project>().WithMany().HasForeignKey(x => x.ProjectId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.ProjectId, x.Status }).HasFilter(notDeleted);
            entity.HasIndex(x => x.JobId);
            entity.HasIndex(x => new { x.CreatedAtUtc, x.PageNumber }).HasFilter("[Status] IN (2, 3) AND [IsDeleted] = 0").HasDatabaseName("IX_DrawingPages_Open");
        });

        modelBuilder.Entity<Post>(entity =>
        {
            Map(entity, "Posts");
            entity.Property(x => x.Title).HasMaxLength(200);
            entity.Property(x => x.Body).HasMaxLength(4000);
            entity.HasOne<Project>().WithMany().HasForeignKey(x => x.ProjectId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne<Unit>().WithMany().HasForeignKey(x => x.UnitId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.TenantId, x.Status, x.CreatedAtUtc });
            entity.HasIndex(x => x.ScheduledForUtc).HasFilter("[Status] = 3").HasDatabaseName("IX_Posts_Scheduled");
        });

        modelBuilder.Entity<UnitOffer>(entity =>
        {
            Map(entity, "UnitOffers");
            entity.Property(x => x.Title).HasMaxLength(200);
            entity.Property(x => x.Description).HasMaxLength(1000);
            entity.Property(x => x.DiscountPercent).HasPrecision(5, 2);
            entity.Property(x => x.DiscountAmount).HasPrecision(18, 2);
            entity.Property(x => x.OfferPrice).HasPrecision(18, 2);
            entity.HasOne<Project>().WithMany().HasForeignKey(x => x.ProjectId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne<Unit>().WithMany().HasForeignKey(x => x.UnitId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.TenantId, x.ProjectId, x.IsActive });
            entity.HasIndex(x => new { x.TenantId, x.UnitId, x.IsActive });
        });

        modelBuilder.Entity<PriceSheetImport>(entity =>
        {
            Map(entity, "PriceSheetImportBatches");
            entity.Property(x => x.FileName).HasMaxLength(260);
            entity.HasOne<Project>().WithMany().HasForeignKey(x => x.ProjectId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => new { x.TenantId, x.Status, x.CreatedAtUtc });
        });

        modelBuilder.Entity<PriceSheetImportRow>(entity =>
        {
            Map(entity, "PriceSheetImportRows");
            entity.Property(x => x.ErrorCode).HasMaxLength(60);
            entity.Property(x => x.UnitRowVersion).HasMaxLength(16);
            entity.HasOne<PriceSheetImport>().WithMany(x => x.Rows).HasForeignKey(x => x.ImportId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(x => new { x.ImportId, x.RowNumber }).IsUnique();
        });

        modelBuilder.Entity<PriceRule>(entity =>
        {
            Map(entity, "PriceRules");
            entity.HasIndex(x => x.TenantId).IsUnique().HasDatabaseName("UQ_PriceRules_Tenant");
        });

        modelBuilder.Entity<PriceApproval>(entity =>
        {
            Map(entity, "PriceApprovals");
            entity.Property(x => x.CurrentPrice).HasPrecision(18, 2);
            entity.Property(x => x.NewPrice).HasPrecision(18, 2);
            entity.Property(x => x.Note).HasMaxLength(PriceApproval.MaxTextLength);
            entity.Property(x => x.DecisionReason).HasMaxLength(PriceApproval.MaxTextLength);
            entity.HasOne(x => x.Unit).WithMany().HasForeignKey(x => x.UnitId).OnDelete(DeleteBehavior.NoAction);
            entity.HasIndex(x => x.UnitId).IsUnique().HasFilter(Database.IsSqlServer() ? "[Status] = 1" : "\"Status\" = 1").HasDatabaseName("UQ_PriceApprovals_OneWaitingPerUnit");
            entity.HasIndex(x => new { x.TenantId, x.Status, x.CreatedAtUtc }).HasDatabaseName("IX_PriceApprovals_List");
        });

        ApplyGlobalFilters(modelBuilder);
    }

    private void Map<T>(EntityTypeBuilder<T> entity, string table)
        where T : class
    {
        var sqlServer = Database.IsSqlServer();
        entity.ToTable(table, sqlServer ? Schema : null);
        foreach (var property in typeof(T).GetProperties().Where(p => p.SetMethod is not null))
        {
            if (property.PropertyType == typeof(DateTime) || property.PropertyType == typeof(DateTime?))
            {
                entity.Property(property.Name).HasColumnType(sqlServer ? "datetime2(3)" : "TEXT");
            }
            else if (!sqlServer && (property.PropertyType == typeof(decimal) || property.PropertyType == typeof(decimal?)))
            {
                // SQLite, used by some tests, cannot sort or compare decimals.
                entity.Property(property.Name).HasConversion<double>();
            }
        }

        if (typeof(IHasRowVersion).IsAssignableFrom(typeof(T)))
        {
            var version = entity.Property(nameof(IHasRowVersion.RowVersion)).IsConcurrencyToken();
            if (sqlServer)
            {
                version.IsRowVersion();
            }
        }
    }
}

public sealed class CatalogDbContextFactory : IDesignTimeDbContextFactory<CatalogDbContext>
{
    public CatalogDbContext CreateDbContext(string[] args)
    {
        var connectionString = Environment.GetEnvironmentVariable("SQL_SERVER_CONNECTION_STRING")
            ?? "Server=(localdb)\\mssqllocaldb;Database=RealEstateB2B_DesignTime;Trusted_Connection=True;TrustServerCertificate=True;";
        var options = new DbContextOptionsBuilder<CatalogDbContext>()
            .UseSqlServer(connectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", CatalogDbContext.Schema))
            .Options;

        var system = new TenantContext();
        system.SetSystemWorkerContext("catalog-design-time");
        return new CatalogDbContext(options, system);
    }
}

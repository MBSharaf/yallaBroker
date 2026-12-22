using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Marketplace.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Entities;

namespace Platform.Modules.Marketplace.Persistence;

public sealed class MarketplaceDbContext(
    DbContextOptions<MarketplaceDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public const string Schema = "mkt";

    private static readonly DateTime SeedTimestampUtc = new(2026, 12, 21, 0, 0, 0, DateTimeKind.Utc);

    public DbSet<Community> Communities => Set<Community>();
    public DbSet<CommunityPost> CommunityPosts => Set<CommunityPost>();
    public DbSet<SavedItem> SavedItems => Set<SavedItem>();
    public DbSet<SponsoredCampaign> SponsoredCampaigns => Set<SponsoredCampaign>();
    public DbSet<SponsoredCampaignDailyStat> SponsoredCampaignDailyStats => Set<SponsoredCampaignDailyStat>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);
        var isSqlServer = Database.IsSqlServer();
        var notDeletedFilter = isSqlServer ? "[IsDeleted] = 0" : "\"IsDeleted\" = 0";

        modelBuilder.Entity<Community>(entity =>
        {
            Map(entity, "Communities");
            entity.Property(x => x.Slug).HasMaxLength(80).IsRequired();
            entity.Property(x => x.NameEn).HasMaxLength(120).IsRequired();
            entity.Property(x => x.NameAr).HasMaxLength(120).IsRequired();
            entity.Property(x => x.DescriptionEn).HasMaxLength(1000);
            entity.Property(x => x.DescriptionAr).HasMaxLength(1000);
            entity.Property(x => x.CoverImageUrl).HasMaxLength(500);
            entity.Property(x => x.PostingRules).HasMaxLength(1000);
            entity.HasIndex(x => x.Slug).IsUnique().HasFilter(notDeletedFilter).HasDatabaseName("UQ_Communities_Slug");
            entity.HasIndex(x => new { x.IsActive, x.IsArchived, x.DisplayOrder }).HasDatabaseName("IX_Communities_Active_Order");

            entity.HasData(BuildDefaultCommunities());
        });

        modelBuilder.Entity<CommunityPost>(entity =>
        {
            Map(entity, "CommunityPosts");
            entity.HasOne(x => x.Community).WithMany().HasForeignKey(x => x.CommunityId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(x => new { x.CommunityId, x.PostId }).IsUnique().HasDatabaseName("UQ_CommunityPosts_Community_Post");
            entity.HasIndex(x => new { x.CommunityId, x.IsPinned, x.AssignedAtUtc }).HasDatabaseName("IX_CommunityPosts_Feed");
            entity.HasIndex(x => x.PostId).HasDatabaseName("IX_CommunityPosts_PostId");
        });

        modelBuilder.Entity<SavedItem>(entity =>
        {
            Map(entity, "SavedItems");
            entity.HasIndex(x => new { x.TenantId, x.UserId, x.TargetKind, x.TargetId })
                .IsUnique()
                .HasDatabaseName("UQ_SavedItems_Tenant_User_Target");
            entity.HasIndex(x => new { x.TenantId, x.UserId, x.SavedAtUtc })
                .HasDatabaseName("IX_SavedItems_Tenant_User_SavedAt");
        });

        modelBuilder.Entity<SponsoredCampaign>(entity =>
        {
            Map(entity, "SponsoredCampaigns");
            entity.Property(x => x.BadgeLabelEn).HasMaxLength(80).IsRequired();
            entity.Property(x => x.BadgeLabelAr).HasMaxLength(80).IsRequired();
            entity.HasIndex(x => new { x.Status, x.StartsAtUtc, x.EndsAtUtc }).HasDatabaseName("IX_SponsoredCampaigns_Window");
            entity.HasIndex(x => x.PaymentTransactionId).IsUnique()
                .HasFilter(isSqlServer ? "[PaymentTransactionId] IS NOT NULL" : "\"PaymentTransactionId\" IS NOT NULL")
                .HasDatabaseName("UQ_SponsoredCampaigns_Payment");
            entity.HasIndex(x => new { x.TargetCommunityId, x.Status }).HasDatabaseName("IX_SponsoredCampaigns_Community");
        });

        modelBuilder.Entity<SponsoredCampaignDailyStat>(entity =>
        {
            Map(entity, "SponsoredCampaignDailyStats");
            entity.HasOne<SponsoredCampaign>().WithMany().HasForeignKey(x => x.CampaignId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(x => new { x.CampaignId, x.StatDateUtc })
                .IsUnique()
                .HasDatabaseName("UQ_SponsoredStats_Campaign_Date");
        });

        ApplyGlobalFilters(modelBuilder);
    }

    private void Map<T>(EntityTypeBuilder<T> entity, string table) where T : class
    {
        var isSqlServer = Database.IsSqlServer();
        entity.ToTable(table, isSqlServer ? Schema : null);
        foreach (var property in typeof(T).GetProperties().Where(p => p.SetMethod is not null))
        {
            if (property.PropertyType == typeof(DateTime) || property.PropertyType == typeof(DateTime?))
            {
                entity.Property(property.Name).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");
            }
        }

        if (typeof(IHasRowVersion).IsAssignableFrom(typeof(T)))
        {
            var version = entity.Property(nameof(IHasRowVersion.RowVersion)).IsConcurrencyToken();
            if (isSqlServer)
            {
                version.IsRowVersion();
            }
            else
            {
                version.HasDefaultValue(new byte[] { 1 });
            }
        }
    }

    private static object[] BuildDefaultCommunities() =>
    [
        CommunitySeed(1, "new-capital", "New Capital", "العاصمة الإدارية الجديدة", "Residential, administrative and commercial launches in the New Administrative Capital.", "إطلاقات سكنية وإدارية وتجارية في العاصمة الإدارية الجديدة.", 1),
        CommunitySeed(2, "new-cairo", "New Cairo", "القاهرة الجديدة", "Fifth Settlement, Mostakbal City and Golden Square developments.", "مشروعات التجمع الخامس ومدينة المستقبل والمربع الذهبي.", 2),
        CommunitySeed(3, "north-coast", "North Coast", "الساحل الشمالي", "Ras El Hekma, Sidi Abdel Rahman and coastal vacation communities.", "رأس الحكمة وسيدي عبد الرحمن ومشروعات الساحل الشمالي.", 3),
        CommunitySeed(4, "west-cairo", "Sheikh Zayed & October", "الشيخ زايد وأكتوبر", "New Zayed, 6th of October and West Cairo residential compounds.", "زايد الجديدة و6 أكتوبر ومجمعات غرب القاهرة.", 4),
        CommunitySeed(5, "commercial-admin", "Commercial & Admin", "التجاري والإداري", "Malls, offices, clinics and high-yield commercial real estate.", "المولات والمكاتب والعيادات والعقارات التجارية.", 5),
        CommunitySeed(6, "luxury-coastal", "Luxury & Coastal", "العقارات الفاخرة والساحلية", "Signature villas, Red Sea, Ain Sokhna and prime branded residences.", "الفيلات الفاخرة والعين السخنة والبحر الأحمر والوحدات المميزة.", 6),
    ];

    private static object CommunitySeed(
        int seq,
        string slug,
        string nameEn,
        string nameAr,
        string descEn,
        string descAr,
        int order) => new
        {
            Id = new Guid($"30000000-0000-4000-8000-{seq:D12}"),
            Slug = slug,
            NameEn = nameEn,
            NameAr = nameAr,
            DescriptionEn = descEn,
            DescriptionAr = descAr,
            CoverImageUrl = (string?)null,
            PostingRules = (string?)null,
            IsActive = true,
            IsArchived = false,
            DisplayOrder = order,
            CreatedAtUtc = SeedTimestampUtc,
            UpdatedAtUtc = (DateTime?)SeedTimestampUtc,
            IsDeleted = false
        };
}

public sealed class MarketplaceDbContextFactory : IDesignTimeDbContextFactory<MarketplaceDbContext>
{
    public MarketplaceDbContext CreateDbContext(string[] args)
    {
        var connectionString = Environment.GetEnvironmentVariable("SQL_SERVER_CONNECTION_STRING")
            ?? "Server=(localdb)\\mssqllocaldb;Database=RealEstateB2B_DesignTime;Trusted_Connection=True;TrustServerCertificate=True;";
        var options = new DbContextOptionsBuilder<MarketplaceDbContext>()
            .UseSqlServer(connectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", MarketplaceDbContext.Schema))
            .Options;

        var system = new TenantContext();
        system.SetSystemWorkerContext("marketplace-design-time");
        return new MarketplaceDbContext(options, system);
    }
}

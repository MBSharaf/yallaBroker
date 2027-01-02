using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Notifications.Persistence;

public sealed class NotificationsDbContext(
    DbContextOptions<NotificationsDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public DbSet<DeveloperFollow> DeveloperFollows => Set<DeveloperFollow>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<UserNotificationPreference> UserNotificationPreferences => Set<UserNotificationPreference>();
    public DbSet<PushDeviceToken> PushDeviceTokens => Set<PushDeviceToken>();
    public DbSet<SponsoredPushDispatchLog> SponsoredPushDispatchLogs => Set<SponsoredPushDispatchLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        var sql = Database.IsSqlServer();
        var schema = sql ? "ntf" : null;
        var dt = sql ? "datetime2(3)" : "TEXT";

        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);

        modelBuilder.Entity<DeveloperFollow>(entity =>
        {
            entity.ToTable("DeveloperFollows", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);

            entity.HasIndex(x => new { x.TenantId, x.UserId, x.DeveloperTenantId })
                .IsUnique()
                .HasDatabaseName("UQ_DeveloperFollows_Tenant_User_Developer");
            entity.HasIndex(x => new { x.DeveloperTenantId, x.TenantId })
                .HasDatabaseName("IX_DeveloperFollows_Developer_Tenant");

            entity.HasQueryFilter(x =>
                EF.Constant(TenantContext.IsSystemBypass)
                || (TenantContext.TenantId != null && x.TenantId == TenantContext.TenantId
                    && TenantContext.UserId != null && x.UserId == TenantContext.UserId));
        });

        modelBuilder.Entity<Notification>(entity =>
        {
            entity.ToTable("Notifications", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.TitleEn).HasMaxLength(200).IsRequired();
            entity.Property(x => x.TitleAr).HasMaxLength(200).IsRequired();
            entity.Property(x => x.BodyEn).HasMaxLength(1000).IsRequired();
            entity.Property(x => x.BodyAr).HasMaxLength(1000).IsRequired();
            entity.Property(x => x.DeepLink).HasMaxLength(500).IsRequired();
            entity.Property(x => x.EntityType).HasMaxLength(60);
            entity.Property(x => x.DeduplicationKey).HasMaxLength(160);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.ReadAtUtc).HasColumnType(dt);

            entity.HasIndex(x => new { x.TenantId, x.RecipientUserId, x.IsRead, x.CreatedAtUtc })
                .HasDatabaseName("IX_Notifications_Tenant_User_Read_Created");

            // The sender of notifications counts what is unread for people of any company.
            entity.HasIndex(x => x.RecipientUserId)
                .HasFilter(sql ? "[IsRead] = 0" : "\"IsRead\" = 0")
                .HasDatabaseName("IX_Notifications_User_Unread");

            var dedupIndex = entity.HasIndex(x => new { x.RecipientUserId, x.DeduplicationKey })
                .IsUnique()
                .HasDatabaseName("UQ_Notifications_User_Dedup");
            dedupIndex.HasFilter(sql ? "[DeduplicationKey] IS NOT NULL" : "\"DeduplicationKey\" IS NOT NULL");

            entity.HasQueryFilter(x =>
                EF.Constant(TenantContext.IsSystemBypass)
                || (TenantContext.UserId != null && x.RecipientUserId == TenantContext.UserId
                    && x.TenantId == TenantContext.TenantId));
        });

        modelBuilder.Entity<UserNotificationPreference>(entity =>
        {
            entity.ToTable("UserNotificationPreferences", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);

            entity.HasIndex(x => new { x.UserId, x.NotificationType })
                .IsUnique()
                .HasDatabaseName("UQ_UserNotificationPreferences_User_Type");

            entity.HasQueryFilter(x =>
                EF.Constant(TenantContext.IsSystemBypass)
                || (TenantContext.UserId != null && x.UserId == TenantContext.UserId
                    && x.TenantId == TenantContext.TenantId));
        });

        modelBuilder.Entity<PushDeviceToken>(entity =>
        {
            entity.ToTable("PushDeviceTokens", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Token).HasMaxLength(512).IsRequired();
            entity.Property(x => x.DeviceId).HasMaxLength(128);
            entity.Property(x => x.AppVersion).HasMaxLength(40);
            entity.Property(x => x.Language).HasMaxLength(2).IsRequired().HasDefaultValue(PushDeviceToken.DefaultLanguage);
            entity.Property(x => x.RegisteredAtUtc).HasColumnType(dt);
            entity.Property(x => x.LastSeenAtUtc).HasColumnType(dt);
            entity.Property(x => x.RevokedAtUtc).HasColumnType(dt);

            entity.HasIndex(x => x.Token)
                .IsUnique()
                .HasDatabaseName("UQ_PushDeviceTokens_Token");
            entity.HasIndex(x => new { x.TenantId, x.UserId, x.IsActive })
                .HasDatabaseName("IX_PushDeviceTokens_Tenant_User_Active");
            entity.HasIndex(x => new { x.UserId, x.IsActive })
                .HasDatabaseName("IX_PushDeviceTokens_User_Active");

            entity.HasQueryFilter(x =>
                EF.Constant(TenantContext.IsSystemBypass)
                || (TenantContext.UserId != null && x.UserId == TenantContext.UserId
                    && x.TenantId == TenantContext.TenantId));
        });

        modelBuilder.Entity<SponsoredPushDispatchLog>(entity =>
        {
            entity.ToTable("SponsoredPushDispatchLogs", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.DispatchedAtUtc).HasColumnType(dt);

            // Atomic SQL Server Anti-Spam Daily Limit enforcement (prevents concurrent race conditions)
            entity.HasIndex(x => new { x.DispatchDateUtc, x.SequenceNumber })
                .IsUnique()
                .HasDatabaseName("UQ_SponsoredPushDispatchLogs_Date_Sequence");
            entity.HasIndex(x => new { x.CampaignId, x.DispatchedAtUtc })
                .HasDatabaseName("IX_SponsoredPushDispatchLogs_Campaign_DispatchedAt");
        });
    }
}

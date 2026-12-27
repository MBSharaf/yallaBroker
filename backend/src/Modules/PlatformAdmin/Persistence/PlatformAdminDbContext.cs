using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.PlatformAdmin.Persistence;

public sealed class PlatformAdminDbContext(
    DbContextOptions<PlatformAdminDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public const string Schema = "adm";

    public DbSet<PlatformAdminRole> PlatformAdminRoles => Set<PlatformAdminRole>();
    public DbSet<PlatformAdminRolePermission> PlatformAdminRolePermissions => Set<PlatformAdminRolePermission>();
    public DbSet<PlatformAnnouncement> PlatformAnnouncements => Set<PlatformAnnouncement>();
    public DbSet<PostModerationRecord> PostModerationRecords => Set<PostModerationRecord>();
    public DbSet<SupportTicket> SupportTickets => Set<SupportTicket>();
    public DbSet<SupportMessage> SupportMessages => Set<SupportMessage>();
    public DbSet<CompanyNote> CompanyNotes => Set<CompanyNote>();
    public DbSet<ContactRequest> ContactRequests => Set<ContactRequest>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        var sql = Database.IsSqlServer();
        var schema = sql ? Schema : null;
        var dt = sql ? "datetime2(3)" : "TEXT";

        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);

        modelBuilder.Entity<PlatformAdminRole>(entity =>
        {
            entity.ToTable("PlatformAdminRoles", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(80).IsRequired();
            entity.Property(x => x.NormalizedName).HasMaxLength(80).IsRequired();
            entity.Property(x => x.Description).HasMaxLength(400).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            var uq = entity.HasIndex(x => x.NormalizedName)
                .IsUnique()
                .HasDatabaseName("UQ_PlatformAdminRoles_NormalizedName");
            if (sql) uq.HasFilter("[IsDeleted] = 0");
            else uq.HasFilter("\"IsDeleted\" = 0");
        });

        modelBuilder.Entity<PlatformAdminRolePermission>(entity =>
        {
            entity.ToTable("PlatformAdminRolePermissions", schema);
            entity.HasKey(x => new { x.RoleId, x.PermissionKey });
            entity.Property(x => x.PermissionKey).HasMaxLength(100).IsRequired();

            entity.HasOne(x => x.Role)
                .WithMany(r => r.Permissions)
                .HasForeignKey(x => x.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PlatformAnnouncement>(entity =>
        {
            entity.ToTable("PlatformAnnouncements", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.TitleEn).HasMaxLength(160).IsRequired();
            entity.Property(x => x.TitleAr).HasMaxLength(160).IsRequired();
            entity.Property(x => x.BodyEn).HasMaxLength(2000).IsRequired();
            entity.Property(x => x.BodyAr).HasMaxLength(2000).IsRequired();
            entity.Property(x => x.StartsAtUtc).HasColumnType(dt);
            entity.Property(x => x.EndsAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            entity.HasIndex(x => new { x.IsActive, x.Audience, x.StartsAtUtc })
                .HasDatabaseName("IX_PlatformAnnouncements_Active_Audience_StartsAt");
        });

        modelBuilder.Entity<PostModerationRecord>(entity =>
        {
            entity.ToTable("PostModerationRecords", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.DeveloperName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.PostTitle).HasMaxLength(240).IsRequired();
            entity.Property(x => x.Reason).HasMaxLength(500).IsRequired();
            entity.Property(x => x.ModeratedAtUtc).HasColumnType(dt);

            entity.HasIndex(x => x.PostId).HasDatabaseName("IX_PostModerationRecords_PostId");
            entity.HasIndex(x => x.ModeratedAtUtc).HasDatabaseName("IX_PostModerationRecords_ModeratedAtUtc");
        });

        modelBuilder.Entity<SupportTicket>(entity =>
        {
            entity.ToTable("SupportTickets", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.OpenedByName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.CompanyName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Reference).HasMaxLength(6).IsRequired();
            entity.Property(x => x.Subject).HasMaxLength(SupportTicket.MaxSubjectLength).IsRequired();
            entity.Property(x => x.Topic).HasMaxLength(20).IsRequired();
            entity.Property(x => x.LastMessageAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            entity.HasIndex(x => new { x.TenantId, x.OpenedByUserId, x.LastMessageAtUtc })
                .HasDatabaseName("IX_SupportTickets_Tenant_User_LastMessage");
            entity.HasIndex(x => new { x.Status, x.LastMessageAtUtc })
                .HasDatabaseName("IX_SupportTickets_Status_LastMessage");
        });

        modelBuilder.Entity<SupportMessage>(entity =>
        {
            entity.ToTable("SupportMessages", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.AuthorName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Body).HasMaxLength(SupportTicket.MaxBodyLength).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);

            entity.HasOne<SupportTicket>()
                .WithMany(t => t.Messages)
                .HasForeignKey(x => x.TicketId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(x => new { x.TicketId, x.CreatedAtUtc })
                .HasDatabaseName("IX_SupportMessages_Ticket_CreatedAt");
        });

        modelBuilder.Entity<CompanyNote>(entity =>
        {
            entity.ToTable("CompanyNotes", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.AuthorName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Body).HasMaxLength(CompanyNote.MaxLength).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.HasIndex(x => new { x.CompanyId, x.CreatedAtUtc }).HasDatabaseName("IX_CompanyNotes_Company_CreatedAt");
        });

        modelBuilder.Entity<ContactRequest>(entity =>
        {
            entity.ToTable("ContactRequests", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).ValueGeneratedNever();
            entity.Property(x => x.Reference).HasMaxLength(16).IsRequired();
            entity.Property(x => x.FullName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Email).HasMaxLength(256).IsRequired();
            entity.Property(x => x.PhoneNumber).HasMaxLength(50);
            entity.Property(x => x.CompanyName).HasMaxLength(200);
            entity.Property(x => x.Topic).HasMaxLength(20).IsRequired();
            entity.Property(x => x.Message).HasMaxLength(4000).IsRequired();
            entity.Property(x => x.HandledByName).HasMaxLength(200);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.HandledAtUtc).HasColumnType(dt);
            entity.HasIndex(x => new { x.Status, x.CreatedAtUtc }).HasDatabaseName("IX_ContactRequests_Status_CreatedAt");
        });

        ApplyGlobalFilters(modelBuilder);
    }
}

using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Knowledge.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Knowledge.Persistence;

public sealed class KnowledgeDbContext(
    DbContextOptions<KnowledgeDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public const string Schema = "knw";

    public DbSet<KnowledgeDocument> KnowledgeDocuments => Set<KnowledgeDocument>();
    public DbSet<KnowledgeDocumentVersion> KnowledgeDocumentVersions => Set<KnowledgeDocumentVersion>();
    public DbSet<WhatsAppLinkEvent> WhatsAppLinkEvents => Set<WhatsAppLinkEvent>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        var sql = Database.IsSqlServer();
        var schema = sql ? Schema : null;
        var dt = sql ? "datetime2(3)" : "TEXT";

        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);

        modelBuilder.Entity<KnowledgeDocument>(entity =>
        {
            entity.ToTable("KnowledgeDocuments", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.DeveloperName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Title).HasMaxLength(220).IsRequired();
            entity.Property(x => x.Description).HasMaxLength(2000);
            entity.Property(x => x.ProjectName).HasMaxLength(200);
            entity.Property(x => x.UnitCode).HasMaxLength(80);
            entity.Property(x => x.LanguageCode).HasMaxLength(10).IsRequired();
            entity.Property(x => x.TagsCsv).HasMaxLength(400);
            entity.Property(x => x.FaqQuestion).HasMaxLength(500);
            entity.Property(x => x.FaqAnswer).HasMaxLength(4000);
            entity.Property(x => x.CurrentStorageKey).HasMaxLength(500);
            entity.Property(x => x.CurrentFileName).HasMaxLength(260);
            entity.Property(x => x.CurrentContentType).HasMaxLength(120);
            entity.Property(x => x.PublishedAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            entity.HasIndex(x => new { x.TenantId, x.Category, x.Status })
                .HasDatabaseName("IX_KnowledgeDocs_Dev_Category_Status");
            entity.HasIndex(x => new { x.TenantId, x.IsAiSourceEnabled, x.Status, x.VisibilityMode })
                .HasDatabaseName("IX_KnowledgeDocs_Dev_AiSource_Visibility");
            entity.HasIndex(x => new { x.TenantId, x.ProjectId })
                .HasDatabaseName("IX_KnowledgeDocs_Dev_Project");
        });

        modelBuilder.Entity<KnowledgeDocumentVersion>(entity =>
        {
            entity.ToTable("KnowledgeDocumentVersions", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ChangeNote).HasMaxLength(400).IsRequired();
            entity.Property(x => x.StorageKey).HasMaxLength(500);
            entity.Property(x => x.FileName).HasMaxLength(260);
            entity.Property(x => x.ContentType).HasMaxLength(120);
            entity.Property(x => x.TextContentSnapshot).HasMaxLength(4000);
            entity.Property(x => x.UploadedByDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.PublishedAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.Document)
                .WithMany(d => d.Versions)
                .HasForeignKey(x => x.KnowledgeDocumentId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.KnowledgeDocumentId, x.VersionNumber })
                .IsUnique()
                .HasDatabaseName("UQ_KnowledgeDocVersions_Doc_Ver");
        });

        modelBuilder.Entity<WhatsAppLinkEvent>(entity =>
        {
            entity.ToTable("WhatsAppLinkEvents", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ProjectName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.LanguageCode).HasMaxLength(10).IsRequired();
            entity.Property(x => x.OccurredAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasIndex(x => new { x.TenantId, x.OccurredAtUtc, x.EventKind })
                .HasDatabaseName("IX_WhatsAppLinkEvents_Dev_Occurred_Kind");
            entity.HasIndex(x => new { x.TenantId, x.ProjectId })
                .HasDatabaseName("IX_WhatsAppLinkEvents_Dev_Project");
        });

        ApplyGlobalFilters(modelBuilder);
    }
}

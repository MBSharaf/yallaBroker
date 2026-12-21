using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Crm.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Crm.Persistence;

public sealed class CrmDbContext(
    DbContextOptions<CrmDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public DbSet<Lead> Leads => Set<Lead>();
    public DbSet<LeadNote> LeadNotes => Set<LeadNote>();
    public DbSet<LeadHistory> LeadHistory => Set<LeadHistory>();
    public DbSet<Deal> Deals => Set<Deal>();
    public DbSet<DealNote> DealNotes => Set<DealNote>();
    public DbSet<DealHistory> DealHistory => Set<DealHistory>();
    public DbSet<DealDocument> DealDocuments => Set<DealDocument>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        var sql = Database.IsSqlServer();
        var schema = sql ? "crm" : null;
        var dt = sql ? "datetime2(3)" : "TEXT";
        var money = sql ? "decimal(18,2)" : "TEXT";

        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);

        modelBuilder.Entity<Lead>(entity =>
        {
            entity.ToTable("Leads", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ReferenceCode).HasMaxLength(40).IsRequired();
            entity.Property(x => x.DeveloperName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.BrokerageName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.BrokerDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.ProjectName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.UnitCode).HasMaxLength(80);
            entity.Property(x => x.CustomerFullName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.CustomerPhone).HasMaxLength(40).IsRequired();
            entity.Property(x => x.CustomerEmail).HasMaxLength(200);
            entity.Property(x => x.CustomerBudget).HasColumnType(money);
            entity.Property(x => x.CurrencyCode).HasMaxLength(10).IsRequired();
            entity.Property(x => x.LeadSource).HasMaxLength(100).IsRequired();
            entity.Property(x => x.RejectionReason).HasMaxLength(500);
            entity.Property(x => x.UpdateRequestMessage).HasMaxLength(500);
            entity.Property(x => x.AssignedEmployeeDisplayName).HasMaxLength(160);
            entity.Property(x => x.LastNotePreview).HasMaxLength(240);
            entity.Property(x => x.SubmittedAtUtc).HasColumnType(dt);
            entity.Property(x => x.LastActivityAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            entity.HasIndex(x => x.ReferenceCode).IsUnique().HasDatabaseName("UQ_Leads_ReferenceCode");
            entity.HasIndex(x => new { x.DeveloperTenantId, x.Status, x.SubmittedAtUtc })
                .HasDatabaseName("IX_Leads_Dev_Status_SubmittedAt");
            entity.HasIndex(x => new { x.BrokerageTenantId, x.BrokerUserId, x.Status })
                .HasDatabaseName("IX_Leads_Brok_Broker_Status");
        });

        modelBuilder.Entity<LeadNote>(entity =>
        {
            entity.ToTable("LeadNotes", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.AuthorDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Content).HasMaxLength(2000).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.Lead)
                .WithMany(l => l.Notes)
                .HasForeignKey(x => x.LeadId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.LeadId, x.IsInternal })
                .HasDatabaseName("IX_LeadNotes_LeadId_IsInternal");
        });

        modelBuilder.Entity<LeadHistory>(entity =>
        {
            entity.ToTable("LeadHistory", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ActorDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.EventType).HasMaxLength(80).IsRequired();
            entity.Property(x => x.Summary).HasMaxLength(500).IsRequired();
            entity.Property(x => x.OccurredAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.Lead)
                .WithMany(l => l.History)
                .HasForeignKey(x => x.LeadId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.LeadId, x.OccurredAtUtc })
                .HasDatabaseName("IX_LeadHistory_LeadId_OccurredAt");
        });

        modelBuilder.Entity<Deal>(entity =>
        {
            entity.ToTable("Deals", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.DealReference).HasMaxLength(40).IsRequired();
            entity.Property(x => x.LeadReferenceCode).HasMaxLength(40);
            entity.Property(x => x.DeveloperName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.BrokerageName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.BrokerDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.ProjectName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.UnitCode).HasMaxLength(80);
            entity.Property(x => x.CustomerFullName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.CustomerPhone).HasMaxLength(40).IsRequired();
            entity.Property(x => x.DealValue).HasColumnType(money);
            entity.Property(x => x.CurrencyCode).HasMaxLength(10).IsRequired();
            entity.Property(x => x.DisclosedCommissionNote).HasMaxLength(300);
            entity.Property(x => x.StatusReason).HasMaxLength(500);
            entity.Property(x => x.ResponsibleEmployeeDisplayName).HasMaxLength(160);
            entity.Property(x => x.LastNotePreview).HasMaxLength(240);
            entity.Property(x => x.ReservedAtUtc).HasColumnType(dt);
            entity.Property(x => x.ContractedAtUtc).HasColumnType(dt);
            entity.Property(x => x.ClosedAtUtc).HasColumnType(dt);
            entity.Property(x => x.LastActivityAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            entity.HasIndex(x => x.DealReference).IsUnique().HasDatabaseName("UQ_Deals_DealReference");
            entity.HasIndex(x => new { x.DeveloperTenantId, x.Status, x.LastActivityAtUtc })
                .HasDatabaseName("IX_Deals_Dev_Status");
            entity.HasIndex(x => new { x.BrokerageTenantId, x.BrokerUserId, x.Status })
                .HasDatabaseName("IX_Deals_Brok_Broker_Status");
        });

        modelBuilder.Entity<DealNote>(entity =>
        {
            entity.ToTable("DealNotes", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.AuthorDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Content).HasMaxLength(2000).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.Deal)
                .WithMany(d => d.Notes)
                .HasForeignKey(x => x.DealId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.DealId, x.IsInternal })
                .HasDatabaseName("IX_DealNotes_DealId_IsInternal");
        });

        modelBuilder.Entity<DealHistory>(entity =>
        {
            entity.ToTable("DealHistory", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ActorDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.EventType).HasMaxLength(80).IsRequired();
            entity.Property(x => x.Summary).HasMaxLength(500).IsRequired();
            entity.Property(x => x.OccurredAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.Deal)
                .WithMany(d => d.History)
                .HasForeignKey(x => x.DealId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.DealId, x.OccurredAtUtc })
                .HasDatabaseName("IX_DealHistory_DealId_OccurredAt");
        });

        modelBuilder.Entity<DealDocument>(entity =>
        {
            entity.ToTable("DealDocuments", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.UploaderDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.StorageKey).HasMaxLength(400).IsRequired();
            entity.Property(x => x.FileName).HasMaxLength(240).IsRequired();
            entity.Property(x => x.ContentType).HasMaxLength(120).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.Deal)
                .WithMany(d => d.Documents)
                .HasForeignKey(x => x.DealId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.DealId, x.IsInternal })
                .HasDatabaseName("IX_DealDocuments_DealId_IsInternal");
        });

        ApplyGlobalFilters(modelBuilder);
    }
}

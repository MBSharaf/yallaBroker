using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Commissions.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Commissions.Persistence;

public sealed class CommissionsDbContext(
    DbContextOptions<CommissionsDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public DbSet<CommissionPlan> CommissionPlans => Set<CommissionPlan>();
    public DbSet<CommissionRule> CommissionRules => Set<CommissionRule>();
    public DbSet<CommissionRecord> CommissionRecords => Set<CommissionRecord>();
    public DbSet<CommissionPayment> CommissionPayments => Set<CommissionPayment>();
    public DbSet<CommissionHistory> CommissionHistory => Set<CommissionHistory>();
    public DbSet<CommissionObjection> CommissionObjections => Set<CommissionObjection>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        var sql = Database.IsSqlServer();
        var schema = sql ? "com" : null;
        var dt = sql ? "datetime2(3)" : "TEXT";
        var money = sql ? "decimal(18,2)" : "TEXT";
        var rate = sql ? "decimal(6,4)" : "TEXT";

        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);

        modelBuilder.Entity<CommissionPlan>(entity =>
        {
            entity.ToTable("CommissionPlans", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Description).HasMaxLength(1500);
            entity.Property(x => x.ProjectName).HasMaxLength(200);
            entity.Property(x => x.CurrencyCode).HasMaxLength(10).IsRequired();
            entity.Property(x => x.EligibilityTerms).HasMaxLength(1500);
            entity.Property(x => x.EffectiveFromUtc).HasColumnType(dt);
            entity.Property(x => x.EffectiveToUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            entity.HasIndex(x => new { x.TenantId, x.ProjectId, x.IsActive })
                .HasDatabaseName("IX_CommPlans_Dev_Project");
        });

        modelBuilder.Entity<CommissionRule>(entity =>
        {
            entity.ToTable("CommissionRules", schema, t =>
            {
                if (sql)
                {
                    t.HasCheckConstraint("CK_CommissionRules_NonNegativeAmounts",
                        "([RatePercent] IS NULL OR [RatePercent] >= 0) AND ([FixedAmount] IS NULL OR [FixedAmount] >= 0) AND ([BonusRatePercent] IS NULL OR [BonusRatePercent] >= 0) AND ([BonusFixedAmount] IS NULL OR [BonusFixedAmount] >= 0)");
                }
            });
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(200).IsRequired();
            entity.Property(x => x.ProjectName).HasMaxLength(200);
            entity.Property(x => x.BrokerageName).HasMaxLength(200);
            entity.Property(x => x.UnitCode).HasMaxLength(80);
            entity.Property(x => x.MinDealValue).HasColumnType(money);
            entity.Property(x => x.MaxDealValue).HasColumnType(money);
            entity.Property(x => x.RatePercent).HasColumnType(rate);
            entity.Property(x => x.FixedAmount).HasColumnType(money);
            entity.Property(x => x.BonusRatePercent).HasColumnType(rate);
            entity.Property(x => x.BonusFixedAmount).HasColumnType(money);
            entity.Property(x => x.OfferStartsAtUtc).HasColumnType(dt);
            entity.Property(x => x.OfferEndsAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.Plan)
                .WithMany(p => p.Rules)
                .HasForeignKey(x => x.CommissionPlanId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.TenantId, x.CommissionPlanId, x.IsActive })
                .HasDatabaseName("IX_CommRules_Dev_Plan");
        });

        modelBuilder.Entity<CommissionRecord>(entity =>
        {
            entity.ToTable("CommissionRecords", schema, t =>
            {
                if (sql)
                {
                    t.HasCheckConstraint("CK_CommissionRecords_AmountsValid",
                        "[DealValue] >= 0 AND [BaseCommissionAmount] >= 0 AND [BonusAmount] >= 0 AND [TotalCommissionAmount] >= 0 AND [PaidAmount] >= 0 AND [RemainingAmount] >= 0 AND [PaidAmount] <= [TotalCommissionAmount]");
                }
            });
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ReferenceCode).HasMaxLength(40).IsRequired();
            entity.Property(x => x.DealReference).HasMaxLength(40).IsRequired();
            entity.Property(x => x.DeveloperName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.BrokerageName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.BrokerDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.ProjectName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.UnitCode).HasMaxLength(80);
            entity.Property(x => x.AppliedPlanName).HasMaxLength(200);
            entity.Property(x => x.AppliedRuleSummary).HasMaxLength(300);
            entity.Property(x => x.DealValue).HasColumnType(money);
            entity.Property(x => x.AppliedRatePercent).HasColumnType(rate);
            entity.Property(x => x.BaseCommissionAmount).HasColumnType(money);
            entity.Property(x => x.BonusAmount).HasColumnType(money);
            entity.Property(x => x.TotalCommissionAmount).HasColumnType(money);
            entity.Property(x => x.PaidAmount).HasColumnType(money);
            entity.Property(x => x.RemainingAmount).HasColumnType(money);
            entity.Property(x => x.CurrencyCode).HasMaxLength(10).IsRequired();
            entity.Property(x => x.EligibilityNotes).HasMaxLength(1500);
            entity.Property(x => x.InternalFinanceNotes).HasMaxLength(2000);
            entity.Property(x => x.CancellationReason).HasMaxLength(1000);
            entity.Property(x => x.EligibleAtUtc).HasColumnType(dt);
            entity.Property(x => x.ApprovedAtUtc).HasColumnType(dt);
            entity.Property(x => x.PaidInFullAtUtc).HasColumnType(dt);
            entity.Property(x => x.CancelledAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            entity.HasIndex(x => x.ReferenceCode).IsUnique().HasDatabaseName("UQ_CommRecords_ReferenceCode");
            entity.HasIndex(x => new { x.DeveloperTenantId, x.Status })
                .HasDatabaseName("IX_CommRecords_Dev_Status");
            entity.HasIndex(x => x.DealId)
                .HasDatabaseName("IX_CommRecords_DealId");
            entity.HasIndex(x => new { x.BrokerageTenantId, x.IsDisclosedToBrokerage, x.Status })
                .HasDatabaseName("IX_CommRecords_Brok_Disclosed_Status");
        });

        modelBuilder.Entity<CommissionPayment>(entity =>
        {
            entity.ToTable("CommissionPayments", schema, t =>
            {
                if (sql)
                {
                    t.HasCheckConstraint("CK_CommissionPayments_PositiveAmount", "[Amount] > 0");
                }
            });
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Amount).HasColumnType(money);
            entity.Property(x => x.CurrencyCode).HasMaxLength(10).IsRequired();
            entity.Property(x => x.ReferenceNumber).HasMaxLength(120).IsRequired();
            entity.Property(x => x.SharedNote).HasMaxLength(1000);
            entity.Property(x => x.InternalFinanceNote).HasMaxLength(1500);
            entity.Property(x => x.RecordedByDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.PaidAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.CommissionRecord)
                .WithMany(r => r.Payments)
                .HasForeignKey(x => x.CommissionRecordId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.CommissionRecordId, x.PaidAtUtc })
                .HasDatabaseName("IX_CommPayments_RecordId_PaidAt");
        });

        modelBuilder.Entity<CommissionHistory>(entity =>
        {
            entity.ToTable("CommissionHistory", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ActorDisplayName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.EventType).HasMaxLength(80).IsRequired();
            entity.Property(x => x.PreviousAmount).HasColumnType(money);
            entity.Property(x => x.NewAmount).HasColumnType(money);
            entity.Property(x => x.Summary).HasMaxLength(600).IsRequired();
            entity.Property(x => x.OccurredAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            entity.HasOne(x => x.CommissionRecord)
                .WithMany(r => r.History)
                .HasForeignKey(x => x.CommissionRecordId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.CommissionRecordId, x.OccurredAtUtc })
                .HasDatabaseName("IX_CommHistory_RecordId_OccurredAt");
        });

        modelBuilder.Entity<CommissionObjection>(entity =>
        {
            var isSql = Database.IsSqlServer();
            var time = isSql ? "datetime2(3)" : "TEXT";
            entity.ToTable("CommissionObjections", isSql ? "com" : null);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.OpenedByName).HasMaxLength(160).IsRequired();
            entity.Property(x => x.Message).HasMaxLength(CommissionObjection.MaxLength).IsRequired();
            entity.Property(x => x.Reply).HasMaxLength(CommissionObjection.MaxLength);
            entity.Property(x => x.RepliedByName).HasMaxLength(160);
            entity.Property(x => x.RepliedAtUtc).HasColumnType(time);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(time);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(time);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(time);
            entity.HasOne<CommissionRecord>().WithMany().HasForeignKey(x => x.CommissionRecordId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(x => x.CommissionRecordId).IsUnique()
                .HasDatabaseName("UQ_CommissionObjections_OneOpenPerRecord")
                .HasFilter(isSql ? "[Reply] IS NULL" : "\"Reply\" IS NULL");
        });

        ApplyGlobalFilters(modelBuilder);
    }
}

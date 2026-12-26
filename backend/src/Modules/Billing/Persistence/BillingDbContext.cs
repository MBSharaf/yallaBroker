using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Billing.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Billing.Persistence;

public sealed class BillingDbContext(
    DbContextOptions<BillingDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public const string Schema = "bil";

    public DbSet<PricingPlan> PricingPlans => Set<PricingPlan>();
    public DbSet<RegionalPlanPrice> RegionalPlanPrices => Set<RegionalPlanPrice>();
    public DbSet<PaymentTransaction> PaymentTransactions => Set<PaymentTransaction>();
    public DbSet<TenantSubscription> TenantSubscriptions => Set<TenantSubscription>();
    public DbSet<TenantAiUsage> TenantAiUsages => Set<TenantAiUsage>();
    public DbSet<TenantAiMonth> TenantAiMonths => Set<TenantAiMonth>();
    public DbSet<PlanAlert> PlanAlerts => Set<PlanAlert>();
    public DbSet<DiscountCode> DiscountCodes => Set<DiscountCode>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        var sql = Database.IsSqlServer();
        var schema = sql ? Schema : null;
        var dt = sql ? "datetime2(3)" : "TEXT";
        var money = sql ? "decimal(12,2)" : "TEXT";

        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);

        modelBuilder.Entity<PricingPlan>(entity =>
        {
            entity.ToTable("PricingPlans", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.PlanCode).HasMaxLength(40).IsRequired();
            entity.Property(x => x.NameEn).HasMaxLength(120).IsRequired();
            entity.Property(x => x.NameAr).HasMaxLength(120).IsRequired();
            entity.Property(x => x.DescriptionEn).HasMaxLength(400).IsRequired();
            entity.Property(x => x.DescriptionAr).HasMaxLength(400).IsRequired();
            entity.Property(x => x.FeaturesJson).HasMaxLength(4000).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            entity.HasIndex(x => x.PlanCode).IsUnique().HasDatabaseName("UQ_PricingPlans_PlanCode");
            entity.HasIndex(x => new { x.AudienceType, x.SortOrder }).HasDatabaseName("IX_PricingPlans_Audience_Sort");
        });

        modelBuilder.Entity<RegionalPlanPrice>(entity =>
        {
            entity.ToTable("RegionalPlanPrices", schema, t =>
            {
                if (sql)
                {
                    t.HasCheckConstraint(
                        "CK_RegionalPlanPrices_Amounts",
                        "[ActualAmount] >= 0 AND ([DisplayOriginalAmount] IS NULL OR [DisplayOriginalAmount] > [ActualAmount])");
                }
            });
            entity.HasKey(x => x.Id);
            entity.Property(x => x.RegionCode).HasMaxLength(10).IsRequired();
            entity.Property(x => x.CurrencyCode).HasMaxLength(3).IsRequired();
            entity.Property(x => x.DisplayOriginalAmount).HasColumnType(money);
            entity.Property(x => x.ActualAmount).HasColumnType(money);
            entity.Property(x => x.MarketingDiscountBadge).HasMaxLength(40);
            entity.Property(x => x.PaymobIntegrationKey).HasMaxLength(40).IsRequired();
            entity.Property(x => x.ChangedByAdminAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            entity.HasOne(x => x.Plan)
                .WithMany(p => p.RegionalPrices)
                .HasForeignKey(x => x.PricingPlanId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.PricingPlanId, x.RegionCode })
                .IsUnique()
                .HasDatabaseName("UQ_RegionalPlanPrices_Plan_Region");
        });

        modelBuilder.Entity<DiscountCode>(entity =>
        {
            entity.ToTable("DiscountCodes", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Code).HasMaxLength(30).IsRequired();
            entity.Property(x => x.PlanCode).HasMaxLength(40);
            entity.Property(x => x.StartsAtUtc).HasColumnType(dt);
            entity.Property(x => x.EndsAtUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);
            entity.HasIndex(x => x.Code).IsUnique().HasDatabaseName("UQ_DiscountCodes_Code");
        });

        modelBuilder.Entity<PaymentTransaction>(entity =>
        {
            entity.ToTable("PaymentTransactions", schema, t =>
            {
                if (sql)
                {
                    t.HasCheckConstraint("CK_PaymentTransactions_PositiveAmount", "[ExpectedAmountCents] > 0 AND [Quantity] >= 1");
                }
            });
            entity.HasKey(x => x.Id);
            entity.Property(x => x.PlanCode).HasMaxLength(40).IsRequired();
            entity.Property(x => x.RegionCode).HasMaxLength(10).IsRequired();
            entity.Property(x => x.CurrencyCode).HasMaxLength(3).IsRequired();
            entity.Property(x => x.PaymobIntentionId).HasMaxLength(120);
            entity.Property(x => x.PaymobOrderId).HasMaxLength(120);
            entity.Property(x => x.PaymobTransactionId).HasMaxLength(120);
            entity.Property(x => x.CheckoutUrl).HasMaxLength(1000);
            entity.Property(x => x.IdempotencyKey).HasMaxLength(120).IsRequired();
            entity.Property(x => x.FailureReason).HasMaxLength(500);
            entity.Property(x => x.DiscountCode).HasMaxLength(30);
            entity.HasIndex(x => x.DiscountCode).HasDatabaseName("IX_PaymentTransactions_DiscountCode")
                .HasFilter(sql ? "[DiscountCode] IS NOT NULL" : "\"DiscountCode\" IS NOT NULL");
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);
            entity.Property(x => x.CompletedAtUtc).HasColumnType(dt);
            entity.Property(x => x.BoostDeliveredAtUtc).HasColumnType(dt);
            entity.Ignore(x => x.UnitPrice);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            entity.HasIndex(x => x.IdempotencyKey).IsUnique().HasDatabaseName("UQ_PaymentTransactions_IdempotencyKey");
            var paymobTxIdx = entity.HasIndex(x => x.PaymobTransactionId)
                .IsUnique()
                .HasDatabaseName("UQ_PaymentTransactions_PaymobTransactionId");
            if (sql) paymobTxIdx.HasFilter("[PaymobTransactionId] IS NOT NULL");
            else paymobTxIdx.HasFilter("\"PaymobTransactionId\" IS NOT NULL");

            entity.HasIndex(x => new { x.TenantId, x.CreatedAtUtc }).HasDatabaseName("IX_PaymentTransactions_Tenant_Created");
        });

        modelBuilder.Entity<TenantSubscription>(entity =>
        {
            entity.ToTable("TenantSubscriptions", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.PlanCode).HasMaxLength(40).IsRequired();
            entity.Property(x => x.RegionCode).HasMaxLength(10).IsRequired();
            entity.Property(x => x.CurrencyCode).HasMaxLength(3).IsRequired();
            entity.Property(x => x.LockedActualAmount).HasColumnType(money);
            entity.Property(x => x.CurrentPeriodStartUtc).HasColumnType(dt);
            entity.Property(x => x.CurrentPeriodEndUtc).HasColumnType(dt);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);

            if (sql) entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            else entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });

            entity.HasIndex(x => new { x.Status, x.CurrentPeriodEndUtc }).HasDatabaseName("IX_TenantSubscriptions_Status_End");

            var uqTenant = entity.HasIndex(x => x.TenantId)
                .IsUnique()
                .HasDatabaseName("UQ_TenantSubscriptions_TenantId");
            if (sql) uqTenant.HasFilter("[IsDeleted] = 0");
            else uqTenant.HasFilter("\"IsDeleted\" = 0");
        });

        modelBuilder.Entity<TenantAiUsage>(entity =>
        {
            entity.ToTable("TenantAiUsages", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);
            // Two top-ups confirmed together must both count: the second save fails, reloads and adds again.
            entity.Property(x => x.PurchasedBalance).IsConcurrencyToken();
            entity.HasIndex(x => x.TenantId).IsUnique().HasDatabaseName("UQ_TenantAiUsages_TenantId");
        });

        modelBuilder.Entity<TenantAiMonth>(entity =>
        {
            entity.ToTable("TenantAiMonths", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);
            entity.HasIndex(x => new { x.TenantId, x.MonthKey }).IsUnique().HasDatabaseName("UQ_TenantAiMonths_Tenant_Month");
        });

        modelBuilder.Entity<PlanAlert>(entity =>
        {
            entity.ToTable("PlanAlerts", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.AlertKey).HasMaxLength(PlanAlert.MaxKeyLength).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dt);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dt);
            entity.HasIndex(x => new { x.TenantId, x.AlertKey }).IsUnique().HasDatabaseName("UQ_PlanAlerts_Tenant_Key");
        });

        ApplyGlobalFilters(modelBuilder);
    }
}

public sealed class BillingDbContextFactory : IDesignTimeDbContextFactory<BillingDbContext>
{
    public BillingDbContext CreateDbContext(string[] args)
    {
        var cs = Environment.GetEnvironmentVariable("SQL_SERVER_CONNECTION_STRING")
            ?? "Server=localhost,1433;Database=YallaBrokerDesign;User Id=sa;Password=DesignTimeOnly_NotUsed!1;TrustServerCertificate=True;";

        var options = new DbContextOptionsBuilder<BillingDbContext>()
            .UseSqlServer(cs, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", BillingDbContext.Schema))
            .Options;

        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("ef-design-time");
        return new BillingDbContext(options, ctx);
    }
}

public static class BillingRlsScripts
{
    public const string DropBillingRlsSql = """
        IF EXISTS (SELECT 1 FROM sys.security_policies WHERE name = N'BillingIsolationPolicy' AND schema_id = SCHEMA_ID(N'sec'))
        BEGIN
            DROP SECURITY POLICY [sec].[BillingIsolationPolicy];
        END
        """;

    public const string AddAiMonthsSql = """
        ALTER SECURITY POLICY [sec].[BillingIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantAiMonths],
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantAiMonths] AFTER INSERT,
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantAiMonths] AFTER UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantAiMonths] BEFORE DELETE;
        """;

    public const string RemoveAiMonthsSql = """
        ALTER SECURITY POLICY [sec].[BillingIsolationPolicy]
            DROP FILTER PREDICATE ON [bil].[TenantAiMonths],
            DROP BLOCK PREDICATE ON [bil].[TenantAiMonths] AFTER INSERT,
            DROP BLOCK PREDICATE ON [bil].[TenantAiMonths] AFTER UPDATE,
            DROP BLOCK PREDICATE ON [bil].[TenantAiMonths] BEFORE DELETE;
        """;

    public const string AddPlanAlertsSql = """
        ALTER SECURITY POLICY [sec].[BillingIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[PlanAlerts],
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[PlanAlerts] AFTER INSERT,
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[PlanAlerts] AFTER UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[PlanAlerts] BEFORE DELETE;
        """;

    public const string RemovePlanAlertsSql = """
        ALTER SECURITY POLICY [sec].[BillingIsolationPolicy]
            DROP FILTER PREDICATE ON [bil].[PlanAlerts],
            DROP BLOCK PREDICATE ON [bil].[PlanAlerts] AFTER INSERT,
            DROP BLOCK PREDICATE ON [bil].[PlanAlerts] AFTER UPDATE,
            DROP BLOCK PREDICATE ON [bil].[PlanAlerts] BEFORE DELETE;
        """;

    public const string CreateBillingRlsSql = """
        CREATE SECURITY POLICY [sec].[BillingIsolationPolicy]
            ADD FILTER PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[PaymentTransactions],
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[PaymentTransactions] AFTER INSERT,
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[PaymentTransactions] AFTER UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[PaymentTransactions] BEFORE DELETE,
            ADD FILTER PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantSubscriptions],
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantSubscriptions] AFTER INSERT,
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantSubscriptions] AFTER UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantSubscriptions] BEFORE DELETE,
            ADD FILTER PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantAiUsages],
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantAiUsages] AFTER INSERT,
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantAiUsages] AFTER UPDATE,
            ADD BLOCK PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId]) ON [bil].[TenantAiUsages] BEFORE DELETE
        WITH (STATE = ON, SCHEMABINDING = ON);
        """;
}

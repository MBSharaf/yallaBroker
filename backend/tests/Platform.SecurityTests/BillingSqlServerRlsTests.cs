using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.SecurityTests;

/// <summary>
/// Real Microsoft SQL Server 2022 verification for Billing (Stages B1 &amp; B2):
///   1. Verifies BillingSchemaAndRls migration creates [bil].[PricingPlans], [bil].[RegionalPlanPrices],
///      [bil].[PaymentTransactions], [bil].[TenantSubscriptions] with CHECK constraints &amp; ROWVERSION.
///   2. Verifies BillingCatalogSeeder is idempotent (13 plans × 4 regions = 52 prices).
///   3. Verifies SQL Server RLS [sec].[BillingIsolationPolicy] isolates PaymentTransactions &amp; TenantSubscriptions
///      across Tenant A, Tenant B, and PlatformAdmin even with IgnoreQueryFilters() and raw SQL mutations.
/// </summary>
[Trait("Category", "RequiresSqlServer")]
public sealed class BillingSqlServerRlsTests : IAsyncLifetime
{
    private readonly SqlServerTestDatabase _database = new();

    public async Task InitializeAsync()
    {
        await _database.StartAsync();

        var sys = SystemContext();
        await using (var platformDb = new PlatformDbContext(
            new DbContextOptionsBuilder<PlatformDbContext>().UseSqlServer(_database.ConnectionString).Options, sys))
        {
            await platformDb.Database.MigrateAsync();
        }

        await using var bilDb = Open(sys);
        await bilDb.Database.MigrateAsync();
        await BillingCatalogSeeder.SeedAsync(bilDb);
    }

    public async Task DisposeAsync() => await _database.DisposeAsync();

    [Fact]
    public async Task BillingMigrationAndSeeder_ShouldSeed52RegionalPricesIdempotently_AndEnforceCheckConstraint()
    {
        var sys = SystemContext();
        await using var db = Open(sys);

        // Idempotent second run must NOT duplicate any plans or regional prices
        await BillingCatalogSeeder.SeedAsync(db);

        var plans = await db.PricingPlans.AsNoTracking().Include(p => p.RegionalPrices).ToListAsync();
        plans.Count.ShouldBe(13);
        plans.Sum(p => p.RegionalPrices.Count).ShouldBe(52);

        var devStarter = plans.Single(p => p.PlanCode == "DEV_STARTER");
        devStarter.RegionalPrices.Single(r => r.RegionCode == "EG").ActualAmount.ShouldBe(11_400m);
        devStarter.RegionalPrices.Single(r => r.RegionCode == "EG").DisplayOriginalAmount.ShouldBe(15_200m);
        devStarter.RegionalPrices.Single(r => r.RegionCode == "INTL").CurrencyCode.ShouldBe("USD");
        devStarter.RegionalPrices.Single(r => r.RegionCode == "INTL").ActualAmount.ShouldBe(690m);

        // SQL Server CHECK constraint CK_RegionalPlanPrices_Amounts must reject DisplayOriginalAmount <= ActualAmount
        await Should.ThrowAsync<SqlException>(() => db.Database.ExecuteSqlRawAsync(
            """
            INSERT INTO [bil].[RegionalPlanPrices]
                ([Id],[PricingPlanId],[RegionCode],[CurrencyCode],[DisplayOriginalAmount],[ActualAmount],[MarketingDiscountBadge],[PaymobIntegrationKey],[IsActive],[CreatedAtUtc],[UpdatedAtUtc])
            VALUES
                (NEWID(), @p0, N'TEST', N'USD', 50.00, 100.00, N'-25%', N'TEST', 1, SYSUTCDATETIME(), SYSUTCDATETIME())
            """,
            new SqlParameter("@p0", devStarter.Id)));
    }

    [Fact]
    public async Task SqlServerRls_BillingIsolationPolicy_ShouldIsolateTransactionsAndSubscriptionsAcrossTenants()
    {
        var tenantA = Guid.CreateVersion7();
        var tenantB = Guid.CreateVersion7();
        var userA = Guid.CreateVersion7();
        var userB = Guid.CreateVersion7();
        var adminUser = Guid.CreateVersion7();
        var now = DateTime.UtcNow;

        Guid planId;
        Guid txAId;
        Guid subAId;

        await using (var dbSys = Open(SystemContext()))
        {
            planId = await dbSys.PricingPlans.AsNoTracking()
                .Where(p => p.PlanCode == "BRK_VIP")
                .Select(p => p.Id)
                .SingleAsync();
        }

        // Seed 1 transaction + 1 subscription for Tenant A
        await using (var dbA = Open(Brokerage(tenantA, userA)))
        {
            var tx = PaymentTransaction.CreatePending(tenantA, planId, "BRK_VIP", 1, "EG", "EGP", 1_140_000L, $"rls-key-{tenantA:N}", now);
            var sub = TenantSubscription.ActivateNew(tenantA, planId, "BRK_VIP", "EG", "EGP", 11_400m, now, now.AddMonths(1));
            dbA.PaymentTransactions.Add(tx);
            dbA.TenantSubscriptions.Add(sub);
            await dbA.SaveChangesAsync();
            txAId = tx.Id;
            subAId = sub.Id;
        }

        // Tenant B MUST see 0 transactions & 0 subscriptions even with IgnoreQueryFilters(), and raw SQL UPDATE/INSERT MUST fail or affect 0!
        await using (var dbB = Open(Brokerage(tenantB, userB)))
        {
            (await dbB.PaymentTransactions.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbB.TenantSubscriptions.IgnoreQueryFilters().CountAsync()).ShouldBe(0);

            var updated = await dbB.Database.ExecuteSqlRawAsync(
                "UPDATE [bil].[TenantSubscriptions] SET [LockedActualAmount] = 1 WHERE [Id] = @p0",
                new SqlParameter("@p0", subAId));
            updated.ShouldBe(0);

            await Should.ThrowAsync<SqlException>(() => dbB.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO [bil].[PaymentTransactions]
                    ([Id],[TenantId],[PricingPlanId],[PlanCode],[Quantity],[RegionCode],[CurrencyCode],[ExpectedAmountCents],[Status],[IdempotencyKey],[CreatedAtUtc],[IsDeleted])
                VALUES
                    (NEWID(), @p0, @p1, N'BRK_VIP', 1, N'EG', N'EGP', 1140000, 1, N'forged-cross-tenant', SYSUTCDATETIME(), 0)
                """,
                new SqlParameter("@p0", tenantA),
                new SqlParameter("@p1", planId)));
        }

        // Platform Admin without SystemBypass also sees 0 rows in Tenant B / Tenant A tables
        await using (var dbAdmin = Open(PlatformAdmin(adminUser)))
        {
            (await dbAdmin.PaymentTransactions.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbAdmin.TenantSubscriptions.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
        }

        // Tenant A still owns both records intact!
        await using var verifyA = Open(Brokerage(tenantA, userA));
        (await verifyA.PaymentTransactions.CountAsync(t => t.Id == txAId)).ShouldBe(1);
        (await verifyA.TenantSubscriptions.SingleAsync(s => s.Id == subAId)).LockedActualAmount.ShouldBe(11_400m);
    }

    [Fact]
    public async Task AiMonths_StayWithTheirCompany_AndTheUpgradeKeepsTheRunningMonth()
    {
        var tenantA = Guid.CreateVersion7();
        var tenantB = Guid.CreateVersion7();
        await using (var db = Open(SystemContext()))
        {
            // Go back to the version before the table, with a company that already used messages, and upgrade again.
            await db.GetService<IMigrator>().MigrateAsync("AdminBillingControl");
            await db.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO [bil].[TenantAiUsages] ([Id],[TenantId],[MonthKey],[UsedThisMonth],[PurchasedBalance],[CreatedAtUtc],[IsDeleted])
                VALUES (NEWID(), @p0, 202612, 7, 0, SYSUTCDATETIME(), 0)
                """,
                new SqlParameter("@p0", tenantA));
            await db.Database.MigrateAsync();
        }

        await using (var dbA = Open(Brokerage(tenantA, Guid.CreateVersion7())))
        {
            var month = await dbA.TenantAiMonths.SingleAsync();
            (month.MonthKey, month.Messages).ShouldBe((202612, 7));
        }

        await using var dbB = Open(Brokerage(tenantB, Guid.CreateVersion7()));
        (await dbB.TenantAiMonths.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
        (await dbB.Database.ExecuteSqlRawAsync("UPDATE [bil].[TenantAiMonths] SET [Messages] = 0")).ShouldBe(0);
        await Should.ThrowAsync<SqlException>(() => dbB.Database.ExecuteSqlRawAsync(
            "INSERT INTO [bil].[TenantAiMonths] ([Id],[TenantId],[MonthKey],[Messages],[CreatedAtUtc],[IsDeleted]) VALUES (NEWID(), @p0, 202611, 1, SYSUTCDATETIME(), 0)",
            new SqlParameter("@p0", tenantA)));
        await Should.ThrowAsync<SqlException>(() => dbB.Database.ExecuteSqlRawAsync(
            "INSERT INTO [bil].[SentNotices] ([Id],[TenantId],[Key],[CreatedAtUtc],[IsDeleted]) VALUES (NEWID(), @p0, 'x', SYSUTCDATETIME(), 0)",
            new SqlParameter("@p0", tenantA)));
    }

    private BillingDbContext Open(TenantContext ctx)
    {
        var options = new DbContextOptionsBuilder<BillingDbContext>()
            .UseSqlServer(_database.ConnectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", BillingDbContext.Schema))
            .AddInterceptors(new TenantSessionContextInterceptor(ctx))
            .Options;
        return new BillingDbContext(options, ctx);
    }

    private static TenantContext SystemContext()
    {
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("billing-rls-test");
        return ctx;
    }

    private static TenantContext Brokerage(Guid tenantId, Guid userId)
    {
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(tenantId, CompanyType.Brokerage, false, userId, ActorType.CompanyEmployee);
        return ctx;
    }

    private static TenantContext PlatformAdmin(Guid userId)
    {
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(null, CompanyType.Platform, false, userId, ActorType.PlatformAdmin);
        return ctx;
    }
}

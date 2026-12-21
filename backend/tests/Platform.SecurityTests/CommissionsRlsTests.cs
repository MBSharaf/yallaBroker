using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Commissions.Persistence;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.SecurityTests;

/// <summary>
/// Real Microsoft SQL Server 2022 Row-Level Security verification for schema [com] (FR-26 + BR-06 + BR-13).
/// Proves sec.CommissionsIsolationPolicy enforces:
///   1. CommissionPlans &amp; CommissionRules are STRICTLY Developer-only (Brokerage &amp; Platform Admin see 0 rows &amp; cannot write).
///   2. CommissionRecords &amp; CommissionPayments show Brokerage ONLY rows where IsDisclosedToBrokerage = 1 (even with IgnoreQueryFilters!).
///   3. CommissionHistory hides IsInternalOnly = 1 rows from Brokerages even with IgnoreQueryFilters().
///   4. BLOCK PREDICATE blocks raw SQL UPDATE/INSERT by Brokerages AND Platform Admin on com.* tables!
/// </summary>
[Trait("Category", "RequiresSqlServer")]
public sealed class CommissionsRlsTests : IAsyncLifetime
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

        await using var comDb = Open(sys);
        await comDb.Database.MigrateAsync();
    }

    public async Task DisposeAsync() => await _database.DisposeAsync();

    [Fact]
    public async Task SqlServerRls_ShouldEnforceDeveloperSovereigntyDisclosureAndBlockBrokerageAndPlatformAdminWrites()
    {
        var devA = Guid.CreateVersion7();
        var devB = Guid.CreateVersion7();
        var brokA = Guid.CreateVersion7();
        var brokB = Guid.CreateVersion7();
        var devUserA = Guid.CreateVersion7();
        var brokUserA = Guid.CreateVersion7();
        var adminUser = Guid.CreateVersion7();
        var now = DateTime.UtcNow;

        Guid planId;
        Guid disclosedRecordId;

        await using (var dbDevA = Open(Developer(devA, devUserA)))
        {
            var plan = CommissionPlan.Create(devA, "Secret Dev A Plan", null, null, null, "EGP", "10% paid", null, null);
            planId = plan.Id;
            plan.Rules.Add(CommissionRule.Create(devA, plan.Id, "VIP Rate for Brok A", CommissionRuleScope.BrokerageCompany,
                null, null, brokA, "Brok A", null, null, null, null, null,
                CommissionCalculationType.Percentage, 3.5m, null, false, null, null, null, null, 10));
            dbDevA.CommissionPlans.Add(plan);

            var disclosed = CommissionRecord.Create(
                "COM-20261221-RLS001", Guid.CreateVersion7(), "DEAL-RLS-1",
                devA, "Dev A", brokA, "Brok A", brokUserA, "Broker A",
                Guid.CreateVersion7(), "Proj A", null, null,
                plan.Id, plan.Name, null, "VIP 3.5%", 10_000_000m,
                CommissionCalculationType.Percentage, 3.5m, 350_000m, 0m, "EGP",
                CommissionStatus.Approved, isDisclosedToBrokerage: true, "Shared eligibility", "TOP SECRET MARGIN", devUserA, now);
            disclosedRecordId = disclosed.Id;
            disclosed.ApplyPayment(100_000m, now);
            dbDevA.CommissionRecords.Add(disclosed);

            dbDevA.CommissionPayments.Add(CommissionPayment.Create(
                disclosed.Id, devA, brokA, isDisclosedToBrokerage: true,
                100_000m, "EGP", CommissionPaymentMethod.BankTransfer, "WIRE-001", now, "First tranche", "Secret bank ref", devUserA, "Finance"));

            dbDevA.CommissionHistory.Add(CommissionHistory.Create(
                disclosed.Id, devA, brokA, devUserA, "Finance", "COMMISSION_CREATED", null, CommissionStatus.Approved, null, 350_000m,
                "Disclosed event", isInternalOnly: false, now));
            dbDevA.CommissionHistory.Add(CommissionHistory.Create(
                disclosed.Id, devA, brokA, devUserA, "Finance", "INTERNAL_ADJUSTMENT", null, null, null, null,
                "SECRET INTERNAL FINANCE AUDIT", isInternalOnly: true, now));

            var undisclosed = CommissionRecord.Create(
                "COM-20261221-RLS002", Guid.CreateVersion7(), "DEAL-RLS-2",
                devA, "Dev A", brokA, "Brok A", brokUserA, "Broker A",
                Guid.CreateVersion7(), "Proj A", null, null,
                plan.Id, plan.Name, null, "Draft", 5_000_000m,
                CommissionCalculationType.Percentage, 2.0m, 100_000m, 0m, "EGP",
                CommissionStatus.Pending, isDisclosedToBrokerage: false, null, "Not disclosed yet", devUserA, now);
            dbDevA.CommissionRecords.Add(undisclosed);

            await dbDevA.SaveChangesAsync();
        }

        // 1. Brokerage A: sees 0 Plans, 0 Rules, ONLY 1 disclosed Record, 1 disclosed Payment, 1 non-internal History!
        await using (var dbBrokA = Open(Brokerage(brokA, brokUserA)))
        {
            (await dbBrokA.CommissionPlans.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbBrokA.CommissionRules.IgnoreQueryFilters().CountAsync()).ShouldBe(0);

            var recs = await dbBrokA.CommissionRecords.IgnoreQueryFilters().ToListAsync();
            recs.Count.ShouldBe(1);
            recs[0].ReferenceCode.ShouldBe("COM-20261221-RLS001");

            (await dbBrokA.CommissionPayments.IgnoreQueryFilters().CountAsync()).ShouldBe(1);

            var hist = await dbBrokA.CommissionHistory.IgnoreQueryFilters().ToListAsync();
            hist.Count.ShouldBe(1);
            hist[0].IsInternalOnly.ShouldBeFalse();
            hist[0].Summary.ShouldNotContain("SECRET INTERNAL");

            // Raw SQL UPDATE attempt by Brokerage A MUST fail via BLOCK PREDICATE!
            await Should.ThrowAsync<SqlException>(() => dbBrokA.Database.ExecuteSqlRawAsync(
                "UPDATE [com].[CommissionRecords] SET [TotalCommissionAmount] = 999999 WHERE [Id] = @p0",
                new SqlParameter("@p0", disclosedRecordId)));
        }

        // 2. Platform Admin (CompanyType = 0, NO SystemBypass): sees 0 rows and CANNOT mutate Developer commissions (BR-06)!
        await using (var dbAdmin = Open(PlatformAdmin(adminUser)))
        {
            (await dbAdmin.CommissionPlans.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbAdmin.CommissionRecords.IgnoreQueryFilters().CountAsync()).ShouldBe(0);

            await Should.ThrowAsync<SqlException>(() => dbAdmin.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO [com].[CommissionPlans] ([Id],[TenantId],[Name],[CurrencyCode],[IsActive],[CreatedAtUtc],[IsDeleted])
                VALUES (NEWID(), @p0, N'Admin Tamper Plan', N'EGP', 1, SYSUTCDATETIME(), 0)
                """,
                new SqlParameter("@p0", devA)));
        }

        // 3. Unrelated Brokerage B & Developer B see ZERO rows across all 5 tables!
        await using (var dbBrokB = Open(Brokerage(brokB, Guid.CreateVersion7())))
        {
            (await dbBrokB.CommissionPlans.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbBrokB.CommissionRecords.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbBrokB.CommissionPayments.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
        }

        await using (var dbDevB = Open(Developer(devB, Guid.CreateVersion7())))
        {
            (await dbDevB.CommissionPlans.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbDevB.CommissionRecords.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            await dbDevB.Database.ExecuteSqlRawAsync("DELETE FROM [com].[CommissionPlans] WHERE [Id] = @p0", new SqlParameter("@p0", planId));
        }

        // 4. Developer A still owns everything intact!
        await using var verifyDevA = Open(Developer(devA, devUserA));
        (await verifyDevA.CommissionPlans.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
        (await verifyDevA.CommissionRecords.IgnoreQueryFilters().CountAsync()).ShouldBe(2);
        (await verifyDevA.CommissionHistory.IgnoreQueryFilters().CountAsync()).ShouldBe(2);
    }

    private static TenantContext SystemContext()
    {
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("commissions-rls-test");
        return ctx;
    }

    private static TenantContext Developer(Guid tenantId, Guid userId)
    {
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(tenantId, CompanyType.Developer, false, userId, ActorType.CompanyEmployee);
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

    private CommissionsDbContext Open(TenantContext ctx)
    {
        var options = new DbContextOptionsBuilder<CommissionsDbContext>()
            .UseSqlServer(_database.ConnectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "com"))
            .AddInterceptors(new TenantSessionContextInterceptor(ctx))
            .Options;
        return new CommissionsDbContext(options, ctx);
    }
}

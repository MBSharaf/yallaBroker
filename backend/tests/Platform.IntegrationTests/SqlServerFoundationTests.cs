using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Infrastructure.Pricing.Domain;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>
/// Real Microsoft SQL Server integration tests (Testcontainers.MsSql).
/// Runs on the server in TEST_SQLSERVER, or on Docker when it is not set.
/// </summary>
[Trait("Category", "RequiresSqlServer")]
public sealed class SqlServerFoundationTests : IAsyncLifetime
{
    private readonly SqlServerTestDatabase _database = new();

    public async Task InitializeAsync()
    {
        await _database.StartAsync();

        var systemCtx = new TenantContext();
        systemCtx.SetSystemWorkerContext("sql-init");
        await using var db = CreateSqlContext(systemCtx);
        await db.Database.EnsureCreatedAsync();
        await SqlServerRlsScripts.ApplyFoundationRlsAsync(db);
    }

    public async Task DisposeAsync()
    {
        await _database.DisposeAsync();
    }

    private PlatformDbContext CreateSqlContext(TenantContext tenantContext)
    {
        var clock = new SystemDateTimeProvider(TimeProvider.System);
        var options = new DbContextOptionsBuilder<PlatformDbContext>()
            .UseSqlServer(_database.ConnectionString)
            .AddInterceptors(
                new TenantSessionContextInterceptor(tenantContext),
                new AuditAndSoftDeleteInterceptor(tenantContext, clock))
            .Options;

        return new PlatformDbContext(options, tenantContext);
    }

    [Fact]
    public async Task SqlServer_SeededPlatformSettingsAndRowVersionConcurrency_ShouldWork()
    {
        var tenantA = Guid.CreateVersion7();
        var ctxA = new TenantContext();
        ctxA.SetAuthenticatedContext(tenantA, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);

        Guid settingId;
        await using (var db = CreateSqlContext(ctxA))
        {
            var settingsCount = await db.PlatformSettings.CountAsync();
            settingsCount.ShouldBe(2);

            var entity = TenantSetting.Create(tenantA, "UnitLockTest", "Initial");
            db.TenantSettings.Add(entity);
            await db.SaveChangesAsync();
            settingId = entity.Id;
        }

        await using var db1 = CreateSqlContext(ctxA);
        await using var db2 = CreateSqlContext(ctxA);

        var s1 = await db1.TenantSettings.SingleAsync(x => x.Id == settingId);
        var s2 = await db2.TenantSettings.SingleAsync(x => x.Id == settingId);

        s1.UpdateValue("Winner");
        await db1.SaveChangesAsync();

        s2.UpdateValue("Loser");
        await Should.ThrowAsync<DbUpdateConcurrencyException>(() => db2.SaveChangesAsync());
    }

    [Fact]
    public async Task SqlServer_PlatformMigrations_ShouldApplyGeoPricingSeedAndEnforceUniqueCountryPerPlan()
    {
        var migrationDb = new SqlServerTestDatabase();
        await migrationDb.StartAsync();
        try
        {
            var sysCtx = new TenantContext();
            sysCtx.SetSystemWorkerContext("pricing-migration-test");
            var clock = new SystemDateTimeProvider(TimeProvider.System);
            var options = new DbContextOptionsBuilder<PlatformDbContext>()
                .UseSqlServer(migrationDb.ConnectionString)
                .AddInterceptors(
                    new TenantSessionContextInterceptor(sysCtx),
                    new AuditAndSoftDeleteInterceptor(sysCtx, clock))
                .Options;

            await using var db = new PlatformDbContext(options, sysCtx);
            await db.Database.MigrateAsync();

            (await db.SubscriptionPlans.CountAsync()).ShouldBe(7);
            (await db.PlanPrices.CountAsync()).ShouldBe(28);

            var starterId = await db.SubscriptionPlans
                .AsNoTracking()
                .Where(p => p.Code == "starter")
                .Select(p => p.Id)
                .SingleAsync();

            // Duplicate (PlanId, CountryCode) MUST be rejected by UQ_PlanPrices_PlanId_CountryCode on SQL Server
            db.PlanPrices.Add(PlanPrice.Create(
                starterId, "EG", "EGP", 9999m, 12000m, isActive: true, DateTime.UtcNow));
            await Should.ThrowAsync<DbUpdateException>(() => db.SaveChangesAsync());
        }
        finally
        {
            await migrationDb.DisposeAsync();
        }
    }
}

using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Shared.Abstractions;
using Shouldly;
using Testcontainers.MsSql;

namespace Platform.IntegrationTests;

/// <summary>
/// Real Microsoft SQL Server integration tests (Testcontainers.MsSql).
/// Requires Docker Desktop running locally or in CI.
/// </summary>
[Trait("Category", "RequiresDocker")]
public sealed class SqlServerFoundationTests : IAsyncLifetime
{
    private readonly MsSqlContainer _sqlContainer = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2022-latest")
        .Build();

    public async Task InitializeAsync()
    {
        await _sqlContainer.StartAsync();

        var systemCtx = new TenantContext();
        systemCtx.SetSystemWorkerContext("sql-init");
        await using var db = CreateSqlContext(systemCtx);
        await db.Database.EnsureCreatedAsync();
        await SqlServerRlsScripts.ApplyFoundationRlsAsync(db);
    }

    public async Task DisposeAsync()
    {
        await _sqlContainer.DisposeAsync();
    }

    private PlatformDbContext CreateSqlContext(TenantContext tenantContext)
    {
        var clock = new SystemDateTimeProvider(TimeProvider.System);
        var options = new DbContextOptionsBuilder<PlatformDbContext>()
            .UseSqlServer(_sqlContainer.GetConnectionString())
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
}

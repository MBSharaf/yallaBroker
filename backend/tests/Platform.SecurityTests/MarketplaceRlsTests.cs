using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.SecurityTests;

/// <summary>
/// Real Microsoft SQL Server 2022 Row-Level Security verification for schema [mkt].
/// Proves sec.MarketplaceIsolationPolicy isolates [mkt].[SavedItems] strictly per Brokerage TenantId
/// even when EF Core query filters are bypassed or raw SQL is executed.
/// </summary>
[Trait("Category", "RequiresSqlServer")]
public sealed class MarketplaceRlsTests : IAsyncLifetime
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

        await using var mktDb = Open(sys);
        await mktDb.Database.MigrateAsync();
    }

    public async Task DisposeAsync() => await _database.DisposeAsync();

    [Fact]
    public async Task SqlServerRls_ShouldSeedCommunitiesAndIsolateSavedItemsAcrossBrokerages()
    {
        var brokerageA = Guid.CreateVersion7();
        var brokerageB = Guid.CreateVersion7();
        var userA = Guid.CreateVersion7();
        var userB = Guid.CreateVersion7();
        var projectTarget = Guid.CreateVersion7();

        // Seed communities must exist from real SQL Server migration
        await using (var sysDb = Open(SystemContext()))
        {
            (await sysDb.Communities.CountAsync()).ShouldBe(6);
        }

        await using (var dbA = Open(Brokerage(brokerageA, userA)))
        {
            dbA.SavedItems.Add(SavedItem.Create(brokerageA, userA, SavedTargetKind.Project, projectTarget, DateTime.UtcNow));
            await dbA.SaveChangesAsync();
        }

        await using (var dbB = Open(Brokerage(brokerageB, userB)))
        {
            dbB.SavedItems.Add(SavedItem.Create(brokerageB, userB, SavedTargetKind.Project, Guid.CreateVersion7(), DateTime.UtcNow));
            await dbB.SaveChangesAsync();

            // Even with IgnoreQueryFilters(), SQL Server RLS MUST show ONLY Brokerage B's saved items!
            var visibleToB = await dbB.SavedItems.IgnoreQueryFilters().ToListAsync();
            visibleToB.Count.ShouldBe(1);
            visibleToB[0].TenantId.ShouldBe(brokerageB);

            // Cross-tenant INSERT spoof MUST be blocked by SQL Server RLS BLOCK PREDICATE!
            dbB.SavedItems.Add(SavedItem.Create(brokerageA, userA, SavedTargetKind.Unit, Guid.CreateVersion7(), DateTime.UtcNow));
            await Should.ThrowAsync<DbUpdateException>(() => dbB.SaveChangesAsync());
        }

        // Anonymous context MUST see ZERO saved items even with IgnoreQueryFilters()
        await using var anonDb = Open(new TenantContext());
        (await anonDb.SavedItems.IgnoreQueryFilters().CountAsync()).ShouldBe(0);

        // Raw SQL cross-tenant DELETE attempt by Brokerage B MUST leave Brokerage A's row untouched!
        await using (var dbB2 = Open(Brokerage(brokerageB, userB)))
        {
            await dbB2.Database.ExecuteSqlRawAsync("DELETE FROM [mkt].[SavedItems] WHERE [TenantId] = @p0", new SqlParameter("@p0", brokerageA));
        }

        await using var verifyA = Open(Brokerage(brokerageA, userA));
        (await verifyA.SavedItems.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
    }

    private static TenantContext SystemContext()
    {
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("mkt-rls-test");
        return ctx;
    }

    private static TenantContext Brokerage(Guid tenantId, Guid userId)
    {
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(tenantId, CompanyType.Brokerage, false, userId, ActorType.CompanyEmployee);
        return ctx;
    }

    private MarketplaceDbContext Open(TenantContext tenant)
        => new(new DbContextOptionsBuilder<MarketplaceDbContext>()
            .UseSqlServer(_database.ConnectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", MarketplaceDbContext.Schema))
            .AddInterceptors(
                new TenantSessionContextInterceptor(tenant),
                new AuditAndSoftDeleteInterceptor(tenant, new SystemDateTimeProvider(TimeProvider.System)))
            .Options, tenant);
}

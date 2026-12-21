using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Brokerage.Domain;
using Platform.Modules.Brokerage.Persistence;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.SecurityTests;

/// <summary>
/// Real Microsoft SQL Server 2022 Row-Level Security verification for schema [brk].
/// Proves sec.BrokerageIsolationPolicy isolates [brk].[BrokerageProfiles] strictly per Brokerage TenantId
/// even when EF Core query filters are bypassed or raw SQL is executed.
/// </summary>
[Trait("Category", "RequiresSqlServer")]
public sealed class BrokerageRlsTests : IAsyncLifetime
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

        await using var brkDb = Open(sys);
        await brkDb.Database.MigrateAsync();
    }

    public async Task DisposeAsync() => await _database.DisposeAsync();

    [Fact]
    public async Task SqlServerRls_ShouldIsolateBrokerageProfilesAcrossTenants()
    {
        var brokerageA = Guid.CreateVersion7();
        var brokerageB = Guid.CreateVersion7();

        await using (var dbA = Open(Brokerage(brokerageA)))
        {
            var pA = BrokerageProfile.Create(brokerageA);
            pA.Update("Brokerage A Secret Strategy", "https://a.eg", "+20100001", "a@a.eg", "Cairo", "Luxury");
            dbA.BrokerageProfiles.Add(pA);
            await dbA.SaveChangesAsync();
        }

        await using (var dbB = Open(Brokerage(brokerageB)))
        {
            var pB = BrokerageProfile.Create(brokerageB);
            pB.Update("Brokerage B Profile", "https://b.eg", "+20100002", "b@b.eg", "Alex", "Coastal");
            dbB.BrokerageProfiles.Add(pB);
            await dbB.SaveChangesAsync();

            // Even with IgnoreQueryFilters(), SQL Server RLS shows ONLY Brokerage B!
            var visibleToB = await dbB.BrokerageProfiles.IgnoreQueryFilters().ToListAsync();
            visibleToB.Count.ShouldBe(1);
            visibleToB[0].TenantId.ShouldBe(brokerageB);

            // Cross-tenant INSERT spoof MUST be blocked by SQL Server BLOCK PREDICATE!
            var spoof = BrokerageProfile.Create(brokerageA);
            dbB.BrokerageProfiles.Add(spoof);
            await Should.ThrowAsync<DbUpdateException>(() => dbB.SaveChangesAsync());
        }

        // Anonymous context MUST see ZERO rows
        await using var anonDb = Open(new TenantContext());
        (await anonDb.BrokerageProfiles.IgnoreQueryFilters().CountAsync()).ShouldBe(0);

        // Raw SQL cross-tenant DELETE attempt by Brokerage B MUST leave Brokerage A untouched
        await using (var dbB2 = Open(Brokerage(brokerageB)))
        {
            await dbB2.Database.ExecuteSqlRawAsync(
                "DELETE FROM [brk].[BrokerageProfiles] WHERE [TenantId] = @p0",
                new SqlParameter("@p0", brokerageA));
        }

        await using var verifyA = Open(Brokerage(brokerageA));
        (await verifyA.BrokerageProfiles.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
    }

    private static TenantContext SystemContext()
    {
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("brk-rls-test");
        return ctx;
    }

    private static TenantContext Brokerage(Guid tenantId)
    {
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(tenantId, CompanyType.Brokerage, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        return ctx;
    }

    private BrokerageDbContext Open(TenantContext ctx)
    {
        var options = new DbContextOptionsBuilder<BrokerageDbContext>()
            .UseSqlServer(_database.ConnectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "brk"))
            .AddInterceptors(new TenantSessionContextInterceptor(ctx))
            .Options;
        return new BrokerageDbContext(options, ctx);
    }
}

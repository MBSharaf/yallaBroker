using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Infrastructure.Services;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Platform.Shared.Auditing;
using Shouldly;
using Testcontainers.MsSql;

namespace Platform.SecurityTests;

/// <summary>
/// Mandatory Multi-Tenant SQL Server Row-Level Security (RLS) & Immutability Test Suite.
/// Proves database-engine isolation even when EF Core Query Filters are bypassed or raw SQL is run,
/// plus connection-pooling SESSION_CONTEXT safety and AuditLogs append-only enforcement.
/// </summary>
[Trait("Category", "RequiresDocker")]
public sealed class SqlServerRlsIsolationTests : IAsyncLifetime
{
    private readonly MsSqlContainer _sqlContainer = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2022-latest")
        .Build();

    private string _pooledConnectionString = string.Empty;

    public async Task InitializeAsync()
    {
        await _sqlContainer.StartAsync();
        var builder = new SqlConnectionStringBuilder(_sqlContainer.GetConnectionString())
        {
            Pooling = true,
            MaxPoolSize = 2
        };
        _pooledConnectionString = builder.ConnectionString;

        var sysCtx = new TenantContext();
        sysCtx.SetSystemWorkerContext("rls-setup");
        await using var db = CreateSqlContext(sysCtx);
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
            .UseSqlServer(_pooledConnectionString)
            .AddInterceptors(
                new TenantSessionContextInterceptor(tenantContext),
                new AuditAndSoftDeleteInterceptor(tenantContext, clock))
            .Options;

        return new PlatformDbContext(options, tenantContext);
    }

    [Fact]
    public async Task SqlServerRls_ShouldIsolateTenants_EvenWhenEfQueryFiltersAreIgnored()
    {
        var tenantA = Guid.CreateVersion7();
        var tenantB = Guid.CreateVersion7();

        var ctxA = new TenantContext();
        ctxA.SetAuthenticatedContext(tenantA, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        await using (var dbA = CreateSqlContext(ctxA))
        {
            dbA.TenantSettings.Add(TenantSetting.Create(tenantA, "SecretKey", "Developer A Top Secret"));
            await dbA.SaveChangesAsync();
        }

        var ctxB = new TenantContext();
        ctxB.SetAuthenticatedContext(tenantB, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        await using (var dbB = CreateSqlContext(ctxB))
        {
            dbB.TenantSettings.Add(TenantSetting.Create(tenantB, "SecretKey", "Developer B Secret"));
            await dbB.SaveChangesAsync();

            // Deliberately bypass EF Core Layer 1 filter -> Layer 2 SQL Server RLS MUST still isolate!
            var rowsVisibleToB = await dbB.TenantSettings.IgnoreQueryFilters().ToListAsync();
            rowsVisibleToB.Count.ShouldBe(1);
            rowsVisibleToB[0].TenantId.ShouldBe(tenantB);
        }
    }

    [Fact]
    public async Task SqlServerRls_BlockPredicate_ShouldRejectCrossTenantInsert()
    {
        var tenantA = Guid.CreateVersion7();
        var tenantB = Guid.CreateVersion7();

        var ctxB = new TenantContext();
        ctxB.SetAuthenticatedContext(tenantB, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);

        await using var dbB = CreateSqlContext(ctxB);
        dbB.TenantSettings.Add(TenantSetting.Create(tenantA, "SpoofedKey", "Cross-Tenant Attack"));

        await Should.ThrowAsync<DbUpdateException>(() => dbB.SaveChangesAsync());
    }

    [Fact]
    public async Task ConnectionPoolReuse_ShouldNeverLeakSessionContextAcrossRequests()
    {
        var tenantA = Guid.CreateVersion7();
        var tenantB = Guid.CreateVersion7();

        var ctxA = new TenantContext();
        ctxA.SetAuthenticatedContext(tenantA, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        var ctxB = new TenantContext();
        ctxB.SetAuthenticatedContext(tenantB, CompanyType.Brokerage, true, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        var ctxAnon = new TenantContext();

        await using (var dbA = CreateSqlContext(ctxA))
        {
            dbA.TenantSettings.Add(TenantSetting.Create(tenantA, "PoolKey", "A"));
            await dbA.SaveChangesAsync();
        }

        await using (var dbB = CreateSqlContext(ctxB))
        {
            dbB.TenantSettings.Add(TenantSetting.Create(tenantB, "PoolKey", "B"));
            await dbB.SaveChangesAsync();
        }

        // Rapidly alternate across 30 queries on MaxPoolSize = 2 to prove zero pooled SESSION_CONTEXT leakage
        for (var i = 0; i < 15; i++)
        {
            await using (var qA = CreateSqlContext(ctxA))
            {
                var rows = await qA.TenantSettings.IgnoreQueryFilters().ToListAsync();
                rows.ShouldAllBe(r => r.TenantId == tenantA);
            }

            await using (var qB = CreateSqlContext(ctxB))
            {
                var rows = await qB.TenantSettings.IgnoreQueryFilters().ToListAsync();
                rows.ShouldAllBe(r => r.TenantId == tenantB);
            }

            await using (var qAnon = CreateSqlContext(ctxAnon))
            {
                var rows = await qAnon.TenantSettings.IgnoreQueryFilters().ToListAsync();
                rows.ShouldBeEmpty();
            }
        }
    }

    [Fact]
    public async Task SqlServerAuditTrigger_ShouldBlockRawSqlUpdateAndDeleteOnAuditLogs()
    {
        var tenantA = Guid.CreateVersion7();
        var ctxA = new TenantContext();
        ctxA.SetAuthenticatedContext(tenantA, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);

        await using var db = CreateSqlContext(ctxA);
        var writer = new AuditWriter(db, ctxA, new SystemDateTimeProvider(TimeProvider.System));
        await writer.WriteAsync(new AuditEntry("COMPANY_CREATED", "Company", tenantA.ToString()));
        await db.SaveChangesAsync();

        var updateEx = await Should.ThrowAsync<SqlException>(() =>
            db.Database.ExecuteSqlRawAsync("UPDATE [aud].[AuditLogs] SET [Action] = N'TAMPERED'"));
        updateEx.Number.ShouldBe(50403);

        var deleteEx = await Should.ThrowAsync<SqlException>(() =>
            db.Database.ExecuteSqlRawAsync("DELETE FROM [aud].[AuditLogs]"));
        deleteEx.Number.ShouldBe(50403);
    }

    [Fact]
    public async Task SqlServerRls_ShouldIsolateCompanyVerificationDocumentsEvenWhenEfQueryFiltersIgnored()
    {
        var sysCtx = new TenantContext();
        sysCtx.SetSystemWorkerContext("idn-rls-setup");
        await using (var initDb = CreateIdentitySqlContext(sysCtx))
        {
            await initDb.Database.MigrateAsync();
        }

        var compA = Company.Register("Dev A", "Dev A SAE", CompanyType.Developer, "EG", "RLS-CR-A", "TC-A", null, "a@dev.eg", "010", "Cairo", "A");
        var compB = Company.Register("Dev B", "Dev B SAE", CompanyType.Developer, "EG", "RLS-CR-B", "TC-B", null, "b@dev.eg", "010", "Cairo", "B");

        await using (var seedDb = CreateIdentitySqlContext(sysCtx))
        {
            seedDb.Companies.AddRange(compA, compB);
            seedDb.CompanyVerificationDocuments.Add(CompanyVerificationDocument.Create(
                compA.Id, IdentitySeedIds.EgDevCommercialRegister, "COMMERCIAL_REGISTER", "a.pdf",
                $"tenants/{compA.Id:N}/verification/a.pdf", "application/pdf", 1024));
            seedDb.CompanyVerificationDocuments.Add(CompanyVerificationDocument.Create(
                compB.Id, IdentitySeedIds.EgDevCommercialRegister, "COMMERCIAL_REGISTER", "b.pdf",
                $"tenants/{compB.Id:N}/verification/b.pdf", "application/pdf", 1024));
            await seedDb.SaveChangesAsync();
        }

        var ctxB = new TenantContext();
        ctxB.SetAuthenticatedContext(compB.Id, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        await using var dbB = CreateIdentitySqlContext(ctxB);

        // Even with IgnoreQueryFilters(), SQL Server sec.IdentityIsolationPolicy MUST only return Company B's doc!
        var visible = await dbB.CompanyVerificationDocuments.IgnoreQueryFilters().ToListAsync();
        visible.Count.ShouldBe(1);
        visible[0].CompanyId.ShouldBe(compB.Id);
    }

    private IdentityDbContext CreateIdentitySqlContext(TenantContext tenantContext)
    {
        var clock = new SystemDateTimeProvider(TimeProvider.System);
        var options = new DbContextOptionsBuilder<IdentityDbContext>()
            .UseSqlServer(_pooledConnectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "idn"))
            .AddInterceptors(
                new TenantSessionContextInterceptor(tenantContext),
                new AuditAndSoftDeleteInterceptor(tenantContext, clock))
            .Options;

        return new IdentityDbContext(options, tenantContext);
    }

    [Fact]
    public async Task SqlServerRls_ShouldIsolateTeamsMembershipsAndRolesEvenWhenEfQueryFiltersIgnored()
    {
        var sysCtx = new TenantContext();
        sysCtx.SetSystemWorkerContext("tms-rls-setup");
        await using (var initDb = CreateTeamsSqlContext(sysCtx))
        {
            await initDb.Database.MigrateAsync();
        }

        var tenantA = Guid.CreateVersion7();
        var tenantB = Guid.CreateVersion7();

        await using (var seedDb = CreateTeamsSqlContext(sysCtx))
        {
            seedDb.Roles.AddRange(
                Role.Create(tenantA, CompanyType.Developer, "Secret Role A", "A", false),
                Role.Create(tenantB, CompanyType.Developer, "Role B", "B", false));
            seedDb.CompanyMemberships.AddRange(
                CompanyMembership.Create(tenantA, Guid.CreateVersion7(), "a@dev.eg", "Emp A", null, "Sales", null, DataScope.Own, false, DateTime.UtcNow),
                CompanyMembership.Create(tenantB, Guid.CreateVersion7(), "b@dev.eg", "Emp B", null, "Sales", null, DataScope.Own, false, DateTime.UtcNow));
            await seedDb.SaveChangesAsync();
        }

        var ctxB = new TenantContext();
        ctxB.SetAuthenticatedContext(tenantB, CompanyType.Developer, false, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        await using var dbB = CreateTeamsSqlContext(ctxB);

        var visibleMembers = await dbB.CompanyMemberships.IgnoreQueryFilters().ToListAsync();
        visibleMembers.Count.ShouldBe(1);
        visibleMembers[0].TenantId.ShouldBe(tenantB);

        var visibleRoles = await dbB.Roles.IgnoreQueryFilters().ToListAsync();
        visibleRoles.Count.ShouldBe(1);
        visibleRoles[0].TenantId.ShouldBe(tenantB);
    }

    private TeamsDbContext CreateTeamsSqlContext(TenantContext tenantContext)
    {
        var clock = new SystemDateTimeProvider(TimeProvider.System);
        var options = new DbContextOptionsBuilder<TeamsDbContext>()
            .UseSqlServer(_pooledConnectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "tms"))
            .AddInterceptors(
                new TenantSessionContextInterceptor(tenantContext),
                new AuditAndSoftDeleteInterceptor(tenantContext, clock))
            .Options;

        return new TeamsDbContext(options, tenantContext);
    }
}

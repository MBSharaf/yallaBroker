using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Commissions.Persistence;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.SecurityTests;

/// <summary>
/// Real Microsoft SQL Server 2022 verification for Phase 16:
///   1. Verifies PlatformAdminSchemaAndSeed migration creates [adm].[PlatformAdminRoles],
///      [adm].[PlatformAdminRolePermissions], [adm].[PlatformAnnouncements], and [adm].[PostModerationRecords]
///      and idempotently seeds all 7 default Platform Admin roles.
///   2. Verifies BR-06 at the database layer: SQL Server RLS BLOCK PREDICATES prevent a PlatformAdmin
///      session context from mutating company commercial rows ([com].[CommissionPlans], [crm].[Deals], [cat].[Units]).
/// </summary>
[Trait("Category", "RequiresSqlServer")]
public sealed class PlatformAdminSqlServerTests : IAsyncLifetime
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

        await using (var catDb = OpenCatalog(sys))
        {
            await catDb.Database.MigrateAsync();
        }

        await using (var crmDb = OpenCrm(sys))
        {
            await crmDb.Database.MigrateAsync();
        }

        await using (var comDb = OpenCommissions(sys))
        {
            await comDb.Database.MigrateAsync();
        }

        await using (var adminDb = OpenPlatformAdmin(sys))
        {
            await adminDb.Database.MigrateAsync();
            await PlatformAdminSeeder.SeedDefaultRolesAsync(adminDb);
        }
    }

    public async Task DisposeAsync() => await _database.DisposeAsync();

    [Fact]
    public async Task PlatformAdminMigration_ShouldSeed7RolesIdempotently_AndPersistAnnouncementsAndModeration()
    {
        var sys = SystemContext();
        await using var db = OpenPlatformAdmin(sys);

        // Idempotent second run must not duplicate seeded roles
        await PlatformAdminSeeder.SeedDefaultRolesAsync(db);

        var roles = await db.PlatformAdminRoles.AsNoTracking().Include(r => r.Permissions).ToListAsync();
        roles.Count.ShouldBe(7);
        roles.ShouldContain(r => r.IsSuperAdmin && r.NormalizedName == "SUPERADMIN");
        roles.ShouldContain(r => r.NormalizedName == "CAMPAIGNMANAGER");

        var now = DateTime.UtcNow;
        var ann = PlatformAnnouncement.Create(
            "Launch Notice", "إعلان إطلاق", "SQL Server test", "اختبار SQL",
            AnnouncementAudience.All, AnnouncementSeverity.Info, now, now.AddDays(2), true, Guid.CreateVersion7());
        db.PlatformAnnouncements.Add(ann);

        var mod = PostModerationRecord.Create(
            Guid.CreateVersion7(), Guid.CreateVersion7(), "Dev A", "Spam Post", "Policy violation", Guid.CreateVersion7(), now);
        db.PostModerationRecords.Add(mod);

        await db.SaveChangesAsync();

        (await db.PlatformAnnouncements.CountAsync()).ShouldBe(1);
        (await db.PostModerationRecords.CountAsync()).ShouldBe(1);
    }

    [Fact]
    public async Task SqlServerRls_BR06_ShouldBlockPlatformAdminFromMutatingCompanyCommissionsCrmAndUnits()
    {
        var devTenant = Guid.CreateVersion7();
        var brokTenant = Guid.CreateVersion7();
        var devUser = Guid.CreateVersion7();
        var adminUser = Guid.CreateVersion7();
        var now = DateTime.UtcNow;

        Guid unitId;
        Guid planId;
        Guid dealId;

        // Seed 1 unit, 1 commission plan, and 1 deal under Developer A
        await using (var catDev = OpenCatalog(Developer(devTenant, devUser)))
        {
            var proj = Project.Create(devTenant, new ProjectDetails("Rls Tower", ProjectType.Residential, "Cairo", "New Cairo", null, null, null, 10m, 8));
            catDev.Projects.Add(proj);
            var unit = Unit.Create(devTenant, proj.Id, new UnitDetails("U-101", UnitType.Apartment, 120m, 2, 2, "3", "Park", "Core", 400_000m, null), 4_000_000m);
            catDev.Units.Add(unit);
            await catDev.SaveChangesAsync();
            unitId = unit.Id;
        }

        await using (var comDev = OpenCommissions(Developer(devTenant, devUser)))
        {
            var plan = CommissionPlan.Create(devTenant, "Standard 3%", null, null, null, "EGP", null, null, null);
            comDev.CommissionPlans.Add(plan);
            await comDev.SaveChangesAsync();
            planId = plan.Id;
        }

        await using (var crmDev = OpenCrm(Developer(devTenant, devUser)))
        {
            var deal = Deal.Create(
                dealReference: "DL-RLS-01",
                leadId: null,
                leadReferenceCode: null,
                developerTenantId: devTenant,
                developerName: "Dev A",
                brokerageTenantId: brokTenant,
                brokerageName: "Brok A",
                brokerUserId: Guid.CreateVersion7(),
                brokerDisplayName: "Broker 1",
                projectId: Guid.CreateVersion7(),
                projectName: "Rls Tower",
                unitId: unitId,
                unitCode: "U-101",
                customerFullName: "Client 1",
                customerPhone: "+201001111111",
                dealValue: 4_000_000m,
                currencyCode: "EGP",
                disclosedCommissionNote: null,
                initialStatus: DealStatus.NewLead,
                responsibleEmployeeUserId: devUser,
                responsibleEmployeeDisplayName: "Sales Mgr",
                utcNow: now);
            crmDev.Deals.Add(deal);
            await crmDev.SaveChangesAsync();
            dealId = deal.Id;
        }

        // Now connect with a PlatformAdmin SESSION_CONTEXT (ActorType = PlatformAdmin, IsSystemBypass = 0, TenantId = NULL)
        // Raw SQL UPDATEs MUST either be blocked by RLS BLOCK PREDICATE (SqlException 33504) or affect 0 rows due to FILTER PREDICATE!
        var adminCtx = PlatformAdmin(adminUser);

        await using (var comAdmin = OpenCommissions(adminCtx))
        {
            var affected = await comAdmin.Database.ExecuteSqlRawAsync(
                "UPDATE [com].[CommissionPlans] SET [Name] = N'TamperedByAdmin' WHERE [Id] = {0}", planId);
            affected.ShouldBe(0);
        }

        await using (var crmAdmin = OpenCrm(adminCtx))
        {
            var affected = await crmAdmin.Database.ExecuteSqlRawAsync(
                "UPDATE [crm].[Deals] SET [DealValue] = 1 WHERE [Id] = {0}", dealId);
            affected.ShouldBe(0);
        }

        await using (var catAdmin = OpenCatalog(adminCtx))
        {
            var affected = await catAdmin.Database.ExecuteSqlRawAsync(
                "UPDATE [cat].[Units] SET [Price] = 1 WHERE [Id] = {0}", unitId);
            affected.ShouldBe(0);
        }

        // Verify original commercial values remain 100% untouched!
        await using (var catVerify = OpenCatalog(Developer(devTenant, devUser)))
        {
            var unit = await catVerify.Units.AsNoTracking().FirstAsync(u => u.Id == unitId);
            unit.Price.ShouldBe(4_000_000m);
        }

        await using (var comVerify = OpenCommissions(Developer(devTenant, devUser)))
        {
            var plan = await comVerify.CommissionPlans.AsNoTracking().FirstAsync(p => p.Id == planId);
            plan.Name.ShouldBe("Standard 3%");
        }
    }

    [Fact]
    public async Task SupportTickets_ShouldStayInsideTheirCompany_EvenWithoutFiltersAndWithRawSql()
    {
        var (owner, stranger) = (Guid.CreateVersion7(), Guid.CreateVersion7());
        var user = Guid.CreateVersion7();
        var ticket = SupportTicket.Open(owner, "Owner Co", (byte)CompanyType.Developer, user, "Owner", "Question", "other", "Secret text", DateTime.UtcNow);
        await using (var db = OpenPlatformAdmin(Developer(owner, user)))
        {
            db.SupportTickets.Add(ticket);
            await db.SaveChangesAsync();
        }

        await using var other = OpenPlatformAdmin(Developer(stranger, Guid.CreateVersion7()));
        (await other.SupportTickets.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
        (await other.SupportMessages.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
        (await other.Database.ExecuteSqlRawAsync("UPDATE [adm].[SupportMessages] SET [Body] = N'changed'")).ShouldBe(0);
        await Should.ThrowAsync<SqlException>(() => other.Database.ExecuteSqlRawAsync(
            """
            INSERT INTO [adm].[SupportMessages] ([Id],[TenantId],[TicketId],[IsFromPlatform],[AuthorUserId],[AuthorName],[Body],[CreatedAtUtc])
            VALUES (NEWID(), @p0, @p1, 1, NEWID(), N'Support', N'forged', SYSUTCDATETIME())
            """,
            new SqlParameter("@p0", owner),
            new SqlParameter("@p1", ticket.Id)));

        await using var verify = OpenPlatformAdmin(Developer(owner, user));
        (await verify.SupportMessages.SingleAsync()).Body.ShouldBe("Secret text");
    }

    private PlatformAdminDbContext OpenPlatformAdmin(ITenantContext ctx) => new(BuildOptions<PlatformAdminDbContext>(ctx), ctx);
    private CatalogDbContext OpenCatalog(ITenantContext ctx) => new(BuildOptions<CatalogDbContext>(ctx), ctx);
    private CrmDbContext OpenCrm(ITenantContext ctx) => new(BuildOptions<CrmDbContext>(ctx), ctx);
    private CommissionsDbContext OpenCommissions(ITenantContext ctx) => new(BuildOptions<CommissionsDbContext>(ctx), ctx);

    private DbContextOptions<T> BuildOptions<T>(ITenantContext ctx) where T : DbContext
        => new DbContextOptionsBuilder<T>()
            .UseSqlServer(_database.ConnectionString)
            .AddInterceptors(new TenantSessionContextInterceptor(ctx))
            .Options;

    private static TenantContext SystemContext()
    {
        var c = new TenantContext();
        c.SetSystemWorkerContext("p16-sql-test");
        return c;
    }

    private static TenantContext Developer(Guid tenantId, Guid userId)
    {
        var c = new TenantContext();
        c.SetAuthenticatedContext(tenantId, CompanyType.Developer, false, userId, ActorType.CompanyEmployee);
        return c;
    }

    private static TenantContext PlatformAdmin(Guid userId)
    {
        var c = new TenantContext();
        c.SetAuthenticatedContext(null, CompanyType.Platform, false, userId, ActorType.PlatformAdmin);
        return c;
    }
}

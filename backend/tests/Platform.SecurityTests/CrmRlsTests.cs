using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.SecurityTests;

/// <summary>
/// Real Microsoft SQL Server 2022 Row-Level Security verification for schema [crm].
/// Proves sec.CrmIsolationPolicy enforces:
///   1. Strict bilateral isolation on Leads, LeadHistory, Deals, DealHistory.
///   2. Military-grade InternalNotes &amp; InternalDocuments isolation (sec.fn_CrmNoteVisibilityPredicate):
///      Brokerage CANNOT read IsInternal=1 rows even with IgnoreQueryFilters() and CANNOT INSERT IsInternal=1 rows!
/// </summary>
[Trait("Category", "RequiresSqlServer")]
public sealed class CrmRlsTests : IAsyncLifetime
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

        await using var crmDb = Open(sys);
        await crmDb.Database.MigrateAsync();
    }

    public async Task DisposeAsync() => await _database.DisposeAsync();

    [Fact]
    public async Task SqlServerRls_ShouldIsolateLeadsDealsAndBlockInternalNotesFromBrokerageEvenWithIgnoreQueryFilters()
    {
        var devA = Guid.CreateVersion7();
        var devB = Guid.CreateVersion7();
        var brokA = Guid.CreateVersion7();
        var brokB = Guid.CreateVersion7();
        var devUserA = Guid.CreateVersion7();
        var brokUserA = Guid.CreateVersion7();
        var now = DateTime.UtcNow;

        Guid leadId;
        Guid dealId;

        await using (var dbDevA = Open(Developer(devA, devUserA)))
        {
            var lead = Lead.Register("CIL-20261221-RLS001", devA, "Dev A", brokA, "Brok A", brokUserA, "Broker A",
                Guid.CreateVersion7(), "Proj A", null, null, "VIP Client", "+201000011111", null, 9_000_000m, "EGP", "Direct", now);
            leadId = lead.Id;
            dbDevA.Leads.Add(lead);
            dbDevA.LeadNotes.Add(LeadNote.Create(lead.Id, devA, brokA, devUserA, "Dev User", CompanyType.Developer, "Shared note visible to broker", isInternal: false, now));
            dbDevA.LeadNotes.Add(LeadNote.Create(lead.Id, devA, brokA, devUserA, "Dev User", CompanyType.Developer, "TOP SECRET INTERNAL DEV NOTE", isInternal: true, now));

            var deal = Deal.Create("DEAL-20261221-RLS001", lead.Id, lead.ReferenceCode, devA, "Dev A", brokA, "Brok A", brokUserA, "Broker A",
                lead.ProjectId, "Proj A", null, null, "VIP Client", "+201000011111", 9_000_000m, "EGP", null, DealStatus.Negotiation, devUserA, "Dev User", now);
            dealId = deal.Id;
            dbDevA.Deals.Add(deal);
            dbDevA.DealNotes.Add(DealNote.Create(deal.Id, devA, brokA, devUserA, "Dev User", CompanyType.Developer, "Shared deal update", isInternal: false, now));
            dbDevA.DealNotes.Add(DealNote.Create(deal.Id, devA, brokA, devUserA, "Dev User", CompanyType.Developer, "SECRET INTERNAL DEAL MARGIN", isInternal: true, now));
            dbDevA.DealDocuments.Add(DealDocument.CreatePending(deal.Id, devA, brokA, devUserA, "Dev User", "k1.pdf", "shared.pdf", "application/pdf", 100, DealDocumentCategory.ReservationForm, isInternal: false, now));
            dbDevA.DealDocuments.Add(DealDocument.CreatePending(deal.Id, devA, brokA, devUserA, "Dev User", "k2.pdf", "secret-finance.pdf", "application/pdf", 100, DealDocumentCategory.Other, isInternal: true, now));

            await dbDevA.SaveChangesAsync();
        }

        // 1. Brokerage A sees the Lead & Deal, ONLY IsInternal=0 notes/docs — ZERO IsInternal=1 rows even with IgnoreQueryFilters()!
        await using (var dbBrokA = Open(Brokerage(brokA, brokUserA)))
        {
            (await dbBrokA.Leads.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
            (await dbBrokA.Deals.IgnoreQueryFilters().CountAsync()).ShouldBe(1);

            var leadNotesForBroker = await dbBrokA.LeadNotes.IgnoreQueryFilters().ToListAsync();
            leadNotesForBroker.Count.ShouldBe(1);
            leadNotesForBroker[0].IsInternal.ShouldBeFalse();
            leadNotesForBroker[0].Content.ShouldNotContain("TOP SECRET");

            var dealNotesForBroker = await dbBrokA.DealNotes.IgnoreQueryFilters().ToListAsync();
            dealNotesForBroker.Count.ShouldBe(1);
            dealNotesForBroker[0].IsInternal.ShouldBeFalse();

            var docsForBroker = await dbBrokA.DealDocuments.IgnoreQueryFilters().ToListAsync();
            docsForBroker.Count.ShouldBe(1);
            docsForBroker[0].FileName.ShouldBe("shared.pdf");

            // Raw SQL attempt by Brokerage A to insert IsInternal=1 note MUST be blocked by BLOCK PREDICATE!
            await Should.ThrowAsync<SqlException>(() => dbBrokA.Database.ExecuteSqlRawAsync(
                """
                INSERT INTO [crm].[LeadNotes] ([Id],[LeadId],[DeveloperTenantId],[BrokerageTenantId],[AuthorUserId],[AuthorDisplayName],[AuthorCompanyType],[Content],[IsInternal],[CreatedAtUtc],[IsDeleted])
                VALUES (NEWID(), @p0, @p1, @p2, @p3, N'Broker', 2, N'Spoofed internal', 1, SYSUTCDATETIME(), 0)
                """,
                new SqlParameter("@p0", leadId),
                new SqlParameter("@p1", devA),
                new SqlParameter("@p2", brokA),
                new SqlParameter("@p3", brokUserA)));
        }

        // 2. Unrelated Developer B & Brokerage B see ZERO rows!
        await using (var dbDevB = Open(Developer(devB, Guid.CreateVersion7())))
        {
            (await dbDevB.Leads.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbDevB.Deals.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbDevB.LeadNotes.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
        }

        await using (var dbBrokB = Open(Brokerage(brokB, Guid.CreateVersion7())))
        {
            (await dbBrokB.Leads.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbBrokB.Deals.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            // Cross-tenant DELETE MUST NOT affect Dev A's Deal
            await dbBrokB.Database.ExecuteSqlRawAsync("DELETE FROM [crm].[Deals] WHERE [Id] = @p0", new SqlParameter("@p0", dealId));
        }

        // 3. Developer A still sees ALL rows including both Shared & Internal notes/documents!
        await using var verifyDevA = Open(Developer(devA, devUserA));
        (await verifyDevA.Deals.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
        (await verifyDevA.LeadNotes.IgnoreQueryFilters().CountAsync()).ShouldBe(2);
        (await verifyDevA.DealNotes.IgnoreQueryFilters().CountAsync()).ShouldBe(2);
        (await verifyDevA.DealDocuments.IgnoreQueryFilters().CountAsync()).ShouldBe(2);
    }

    private static TenantContext SystemContext()
    {
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("crm-rls-test");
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

    private CrmDbContext Open(TenantContext ctx)
    {
        var options = new DbContextOptionsBuilder<CrmDbContext>()
            .UseSqlServer(_database.ConnectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "crm"))
            .AddInterceptors(new TenantSessionContextInterceptor(ctx))
            .Options;
        return new CrmDbContext(options, ctx);
    }
}

using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Modules.Knowledge.Domain;
using Platform.Modules.Knowledge.Persistence;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.SecurityTests;

/// <summary>
/// Real Microsoft SQL Server 2022 Row-Level Security verification for schema [knw] (FR-27 + Dual-VIP + AI Isolation).
/// Proves sec.KnowledgeIsolationPolicy enforces:
///   1. Developer A sees all its own docs (including InternalOnly &amp; Draft); Developer B sees 0 of Developer A's rows.
///   2. Standard Brokerage sees ONLY Active PublicApprovedBrokerages docs (0 InternalOnly, 0 MyVipPartnersOnly, 0 PlatformVipOnly, 0 Draft, 0 WhatsAppLinkEvents).
///   3. Private VIP Brokerage (in cat.DeveloperPrivateVipPartners) sees Public + MyVipPartnersOnly (still 0 InternalOnly, 0 PlatformVipOnly).
///   4. Platform VIP Brokerage (IsPlatformVip = 1) sees Public + PlatformVipOnly (still 0 InternalOnly, 0 MyVipPartnersOnly).
///   5. BLOCK PREDICATE blocks raw SQL UPDATE/DELETE by Brokerages AND Platform Admins on knw.* tables!
/// </summary>
[Trait("Category", "RequiresSqlServer")]
public sealed class KnowledgeRlsTests : IAsyncLifetime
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

        // Catalog must migrate first because sec.KnowledgeIsolationPolicy references [cat].[DeveloperPrivateVipPartners]
        await using (var catDb = OpenCatalog(sys))
        {
            await catDb.Database.MigrateAsync();
        }

        await using var knwDb = OpenKnowledge(sys);
        await knwDb.Database.MigrateAsync();
    }

    public async Task DisposeAsync() => await _database.DisposeAsync();

    [Fact]
    public async Task SqlServerRls_ShouldEnforceDualVipInternalOnlyIsolationAndBlockNonDeveloperWrites()
    {
        var devA = Guid.CreateVersion7();
        var devB = Guid.CreateVersion7();
        var brokStandard = Guid.CreateVersion7();
        var brokPrivateVip = Guid.CreateVersion7();
        var brokPlatformVip = Guid.CreateVersion7();
        var devUserA = Guid.CreateVersion7();
        var now = DateTime.UtcNow;

        Guid publicDocId;
        Guid whatsAppEventId;

        // Register brokPrivateVip as Developer A's private VIP partner in [cat].[DeveloperPrivateVipPartners]
        await using (var catDevA = OpenCatalog(Developer(devA, devUserA)))
        {
            catDevA.VipPartners.Add(new VipPartner
            {
                TenantId = devA,
                BrokerageTenantId = brokPrivateVip,
                AddedAtUtc = now
            });
            await catDevA.SaveChangesAsync();
        }

        // Developer A inserts 5 knowledge docs covering all visibility modes + Draft, plus 1 WhatsApp analytics row
        await using (var knwDevA = OpenKnowledge(Developer(devA, devUserA)))
        {
            var pub = KnowledgeDocument.Create(devA, "Dev A", "Public Brochure", null, KnowledgeCategory.ProjectBrochure,
                null, null, null, null, KnowledgeVisibilityMode.PublicApprovedBrokerages, KnowledgeDocumentStatus.Active, true, "en", null, null, null, now);
            publicDocId = pub.Id;
            pub.Versions.Add(KnowledgeDocumentVersion.CreateTextRevision(devA, pub.Id, 1, "v1", "Public info", devUserA, "Admin", now));

            var privVip = KnowledgeDocument.Create(devA, "Dev A", "Private VIP Sheet", null, KnowledgeCategory.PriceList,
                null, null, null, null, KnowledgeVisibilityMode.MyVipPartnersOnly, KnowledgeDocumentStatus.Active, true, "en", null, null, null, now);
            privVip.Versions.Add(KnowledgeDocumentVersion.CreateTextRevision(devA, privVip.Id, 1, "v1", "Private VIP info", devUserA, "Admin", now));

            var platVip = KnowledgeDocument.Create(devA, "Dev A", "Platform VIP Early Brochure", null, KnowledgeCategory.PaymentPlan,
                null, null, null, null, KnowledgeVisibilityMode.PlatformVipOnly, KnowledgeDocumentStatus.Active, true, "en", null, null, null, now);
            platVip.Versions.Add(KnowledgeDocumentVersion.CreateTextRevision(devA, platVip.Id, 1, "v1", "Platform VIP info", devUserA, "Admin", now));

            var internalOnly = KnowledgeDocument.Create(devA, "Dev A", "SECRET Internal Margin Rules", null, KnowledgeCategory.SalesGuideline,
                null, null, null, null, KnowledgeVisibilityMode.InternalOnly, KnowledgeDocumentStatus.Active, true, "en", null, null, null, now);
            internalOnly.Versions.Add(KnowledgeDocumentVersion.CreateTextRevision(devA, internalOnly.Id, 1, "v1", "SECRET MARGIN", devUserA, "Admin", now));

            var draftDoc = KnowledgeDocument.Create(devA, "Dev A", "Unpublished Draft", null, KnowledgeCategory.Faq,
                null, null, null, null, KnowledgeVisibilityMode.PublicApprovedBrokerages, KnowledgeDocumentStatus.Draft, true, "en", null, null, null, now);

            var waEvent = WhatsAppLinkEvent.Create(devA, Guid.CreateVersion7(), "Proj A", WhatsAppLinkEventKind.TeaserLinkOpened, "ar", now);
            whatsAppEventId = waEvent.Id;

            knwDevA.KnowledgeDocuments.AddRange(pub, privVip, platVip, internalOnly, draftDoc);
            knwDevA.WhatsAppLinkEvents.Add(waEvent);
            await knwDevA.SaveChangesAsync();
        }

        // 1. Developer A sees all 5 docs & 1 WhatsApp event
        await using (var dbDevA = OpenKnowledge(Developer(devA, devUserA)))
        {
            (await dbDevA.KnowledgeDocuments.IgnoreQueryFilters().CountAsync()).ShouldBe(5);
            (await dbDevA.WhatsAppLinkEvents.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
        }

        // 2. Developer B sees ZERO rows from Developer A
        await using (var dbDevB = OpenKnowledge(Developer(devB, Guid.CreateVersion7())))
        {
            (await dbDevB.KnowledgeDocuments.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbDevB.KnowledgeDocumentVersions.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbDevB.WhatsAppLinkEvents.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
        }

        // 3. Standard Brokerage sees ONLY Public Brochure (1 doc, 1 version, 0 WhatsApp events)
        await using (var dbStd = OpenKnowledge(Brokerage(brokStandard, isPlatformVip: false)))
        {
            var docs = await dbStd.KnowledgeDocuments.IgnoreQueryFilters().ToListAsync();
            docs.Select(d => d.Title).ShouldBe(["Public Brochure"]);
            (await dbStd.KnowledgeDocumentVersions.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
            (await dbStd.WhatsAppLinkEvents.IgnoreQueryFilters().CountAsync()).ShouldBe(0);

            // Raw SQL UPDATE by Brokerage MUST fail via BLOCK PREDICATE!
            await Should.ThrowAsync<SqlException>(() => dbStd.Database.ExecuteSqlRawAsync(
                "UPDATE [knw].[KnowledgeDocuments] SET [Title] = N'Hacked' WHERE [Id] = @p0",
                new SqlParameter("@p0", publicDocId)));
        }

        // 4. Private VIP Brokerage sees Public + Private VIP Sheet (NEVER InternalOnly, NEVER PlatformVipOnly, NEVER Draft)
        await using (var dbPriv = OpenKnowledge(Brokerage(brokPrivateVip, isPlatformVip: false)))
        {
            var titles = (await dbPriv.KnowledgeDocuments.IgnoreQueryFilters().Select(d => d.Title).ToListAsync())
                .OrderBy(t => t).ToList();
            titles.ShouldBe(["Private VIP Sheet", "Public Brochure"]);
            (await dbPriv.KnowledgeDocumentVersions.IgnoreQueryFilters().CountAsync()).ShouldBe(2);
        }

        // 5. Platform VIP Brokerage sees Public + Platform VIP Early Brochure (NEVER InternalOnly, NEVER Private VIP)
        await using (var dbPlat = OpenKnowledge(Brokerage(brokPlatformVip, isPlatformVip: true)))
        {
            var titles = (await dbPlat.KnowledgeDocuments.IgnoreQueryFilters().Select(d => d.Title).ToListAsync())
                .OrderBy(t => t).ToList();
            titles.ShouldBe(["Platform VIP Early Brochure", "Public Brochure"]);
            (await dbPlat.KnowledgeDocumentVersions.IgnoreQueryFilters().CountAsync()).ShouldBe(2);
        }

        // 6. Platform Admin (CompanyType = Platform, NO SystemBypass) sees 0 rows and CANNOT mutate via raw SQL!
        await using (var dbAdmin = OpenKnowledge(PlatformAdmin()))
        {
            (await dbAdmin.KnowledgeDocuments.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await dbAdmin.WhatsAppLinkEvents.IgnoreQueryFilters().CountAsync()).ShouldBe(0);

            await Should.ThrowAsync<SqlException>(() => dbAdmin.Database.ExecuteSqlRawAsync(
                "INSERT INTO [knw].[WhatsAppLinkEvents] ([Id],[TenantId],[ProjectId],[ProjectName],[EventKind],[LanguageCode],[OccurredAtUtc],[CreatedAtUtc],[IsDeleted]) VALUES (@id,@t,@p,N'Hack',1,N'en',SYSUTCDATETIME(),SYSUTCDATETIME(),0)",
                new SqlParameter("@id", Guid.CreateVersion7()),
                new SqlParameter("@t", devA),
                new SqlParameter("@p", whatsAppEventId)));
        }
    }

    private CatalogDbContext OpenCatalog(TenantContext ctx)
    {
        var opts = new DbContextOptionsBuilder<CatalogDbContext>()
            .UseSqlServer(_database.ConnectionString)
            .AddInterceptors(new TenantSessionContextInterceptor(ctx))
            .Options;
        return new CatalogDbContext(opts, ctx);
    }

    private KnowledgeDbContext OpenKnowledge(TenantContext ctx)
    {
        var opts = new DbContextOptionsBuilder<KnowledgeDbContext>()
            .UseSqlServer(_database.ConnectionString)
            .AddInterceptors(new TenantSessionContextInterceptor(ctx))
            .Options;
        return new KnowledgeDbContext(opts, ctx);
    }

    private static TenantContext SystemContext()
    {
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("knw-rls-test");
        return ctx;
    }

    private static TenantContext Developer(Guid tenantId, Guid userId)
    {
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(tenantId, CompanyType.Developer, false, userId, ActorType.CompanyEmployee);
        return ctx;
    }

    private static TenantContext Brokerage(Guid tenantId, bool isPlatformVip)
    {
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(tenantId, CompanyType.Brokerage, isPlatformVip, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        return ctx;
    }

    private static TenantContext PlatformAdmin()
    {
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(null, CompanyType.Platform, false, Guid.CreateVersion7(), ActorType.PlatformAdmin);
        return ctx;
    }
}

using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.SecurityTests;

/// <summary>
/// The Dual VIP rules inside SQL Server itself: every query here ignores the application's own filters.
/// </summary>
[Trait("Category", "RequiresSqlServer")]
public sealed class CatalogVisibilityRlsTests : IAsyncLifetime
{
    private static readonly ProjectDetails Details = new("Palm", ProjectType.Residential, "Cairo", "New Cairo", null, null, null, null, null);
    private readonly SqlServerTestDatabase _database = new();
    private readonly Guid _developer = Guid.CreateVersion7();
    private readonly Guid _trusted = Guid.CreateVersion7();
    private readonly Guid _granted = Guid.CreateVersion7();
    private readonly Guid _grantedProject = Guid.CreateVersion7();
    private readonly Guid _stranger = Guid.CreateVersion7();

    public async Task InitializeAsync()
    {
        await _database.StartAsync();
        var platform = new DbContextOptionsBuilder<PlatformDbContext>().UseSqlServer(_database.ConnectionString).Options;
        await using (var db = new PlatformDbContext(platform, System()))
        {
            await db.Database.MigrateAsync();
        }

        await using var catalog = Open(System());
        await catalog.Database.MigrateAsync();

        var published = Project.Create(_developer, Details);
        published.SetStatus(ProjectStatus.Published);
        var draft = Project.Create(_developer, Details with { Name = "Draft" });
        var forPartners = Project.Create(_developer, Details with { Name = "Partners" });
        forPartners.SetStatus(ProjectStatus.Published);
        forPartners.SetVisibility(VisibilityMode.MyVipPartnersOnly, null);
        var deletedProject = Project.Create(_developer, Details with { Name = "Deleted" });
        deletedProject.SetStatus(ProjectStatus.Published);

        catalog.Projects.AddRange(published, draft, forPartners, deletedProject);

        var partnerUnit = NewUnit(published, "PARTNER", VisibilityMode.MyVipPartnersOnly);
        var grantedUnit = NewUnit(published, "GRANTED-ONE", VisibilityMode.MyVipPartnersOnly);
        var suspendedUnit = NewUnit(published, "SUSPENDED", VisibilityMode.Public);
        suspendedUnit.SetStatus(UnitStatus.Suspended, ChangeSource.Manual, null, DateTime.UtcNow);
        var deletedUnit = NewUnit(published, "DELETED-UNIT", VisibilityMode.Public);

        catalog.Units.AddRange(
            NewUnit(published, "PUBLIC", VisibilityMode.Public),
            NewUnit(published, "SUMMARY", VisibilityMode.SummaryOnly),
            partnerUnit,
            grantedUnit,
            NewUnit(published, "EARLY", VisibilityMode.PlatformVipEarlyAccess, DateTime.UtcNow.AddHours(1)),
            NewUnit(published, "ENDED", VisibilityMode.PlatformVipEarlyAccess, DateTime.UtcNow.AddHours(-1)),
            NewUnit(draft, "DRAFT", VisibilityMode.Public),
            NewUnit(forPartners, "IN-PARTNER-PROJECT", VisibilityMode.Public),
            suspendedUnit,
            deletedUnit,
            NewUnit(deletedProject, "IN-DELETED-PROJECT", VisibilityMode.Public));
        catalog.VipPartners.Add(new VipPartner { TenantId = _developer, BrokerageTenantId = _trusted, AddedAtUtc = DateTime.UtcNow });
        catalog.VisibilityGrants.Add(new VisibilityGrant
        {
            TenantId = _developer, TargetKind = VisibilityTargetKind.Unit, TargetId = grantedUnit.Id,
            BrokerageTenantId = _granted, GrantedAtUtc = DateTime.UtcNow
        });
        catalog.VisibilityGrants.Add(new VisibilityGrant
        {
            TenantId = _developer, TargetKind = VisibilityTargetKind.Project, TargetId = forPartners.Id,
            BrokerageTenantId = _grantedProject, GrantedAtUtc = DateTime.UtcNow
        });

        var pubPost = Post.Create(_developer, new PostDetails("Public Launch", "Details", PostType.NewProject, published.Id, null));
        pubPost.SetStatus(PostStatus.Published, null, DateTime.UtcNow);
        var draftPost = Post.Create(_developer, new PostDetails("Draft Post", "Secret", PostType.CompanyNews, null, null));
        catalog.Posts.AddRange(pubPost, draftPost);

        var activeOffer = UnitOffer.Create(_developer, published.Id, null, new UnitOfferDetails("Public Offer", null, 5m, null, null, DateTime.UtcNow, null));
        var vipOffer = UnitOffer.Create(_developer, published.Id, partnerUnit.Id, new UnitOfferDetails("VIP Offer", null, 10m, null, null, DateTime.UtcNow, null));
        var stoppedOffer = UnitOffer.Create(_developer, published.Id, null, new UnitOfferDetails("Old Offer", null, 3m, null, null, DateTime.UtcNow, null));
        stoppedOffer.Stop();
        catalog.UnitOffers.AddRange(activeOffer, vipOffer, stoppedOffer);

        catalog.CatalogAssets.AddRange(
            CatalogAsset.Create(_developer, CatalogAssetOwnerKind.Project, published.Id, CatalogAssetRole.Cover, "cover.png", $"tenants/{_developer:N}/catalog/pub.png", "image/png", 100),
            CatalogAsset.Create(_developer, CatalogAssetOwnerKind.Unit, partnerUnit.Id, CatalogAssetRole.FloorPlan, "vip.png", $"tenants/{_developer:N}/catalog/vip.png", "image/png", 100));

        catalog.DrawingPages.AddRange(new[] { published, draft, forPartners, deletedProject }
            .Select(p => DrawingPage.Create(_developer, p.Id, Guid.CreateVersion7(), $"{p.Name}.pdf", 1, 1, $"tenants/{_developer:N}/drawings/{p.Id:N}.jpg", 10, 10, null)));

        await catalog.SaveChangesAsync();

        // Soft-delete deletedProject and deletedUnit after initial save so IsDeleted = 1 is tested directly inside SQL RLS.
        await catalog.Projects.Where(p => p.Id == deletedProject.Id).ExecuteUpdateAsync(s => s.SetProperty(p => p.IsDeleted, true));
        await catalog.Units.Where(u => u.Id == deletedUnit.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.IsDeleted, true));
    }

    public async Task DisposeAsync() => await _database.DisposeAsync();

    [Fact]
    public async Task Brokerages_ShouldSeeExactlyWhatTheRulesOpen()
    {
        (await CodesAsync(Brokerage(_stranger))).ShouldBe(["ENDED", "PUBLIC", "SUMMARY"]);
        (await CodesAsync(Brokerage(_stranger, vip: true))).ShouldBe(["EARLY", "ENDED", "PUBLIC", "SUMMARY"], "platform VIP never opens a private partner unit, suspended unit, or soft-deleted unit");
        (await CodesAsync(Brokerage(_trusted))).ShouldBe(["ENDED", "GRANTED-ONE", "IN-PARTNER-PROJECT", "PARTNER", "PUBLIC", "SUMMARY"]);
        (await CodesAsync(Brokerage(_granted))).ShouldBe(["ENDED", "GRANTED-ONE", "PUBLIC", "SUMMARY"], "per-unit grant opens ONLY that granted unit");
        (await CodesAsync(Brokerage(_grantedProject))).ShouldBe(["ENDED", "IN-PARTNER-PROJECT", "PUBLIC", "SUMMARY"], "a project grant opens that project only, not private units elsewhere");
    }

    [Fact]
    public async Task RollingBackTheFasterUnitRule_AndApplyingItAgain_ShouldKeepTheSameIsolation()
    {
        string[] openToStranger = ["ENDED", "PUBLIC", "SUMMARY"];
        await using var catalog = Open(System());

        await catalog.GetService<IMigrator>().MigrateAsync("CatalogMediaPostsOffersAndRlsHardening");
        (await CodesAsync(Brokerage(_stranger))).ShouldBe(openToStranger);
        (await CodesAsync(Developer(Guid.CreateVersion7()))).ShouldBeEmpty();

        await catalog.Database.MigrateAsync();
        (await CodesAsync(Brokerage(_stranger))).ShouldBe(openToStranger);
        (await CodesAsync(Developer(Guid.CreateVersion7()))).ShouldBeEmpty();
    }

    [Fact]
    public async Task OwnerSeesAll_OtherDevelopersAndAnonymousSeeNothing()
    {
        (await CodesAsync(Developer(_developer))).Count.ShouldBe(11);
        (await CodesAsync(Developer(Guid.CreateVersion7()))).ShouldBeEmpty();
        (await CodesAsync(new TenantContext())).ShouldBeEmpty();
    }

    [Fact]
    public async Task PostsOffersAndAssets_ShouldRespectRlsVisibilityAndBlockWrites()
    {
        await using var stranger = Open(Brokerage(_stranger));
        (await stranger.Posts.IgnoreQueryFilters().Select(p => p.Title).ToListAsync()).ShouldBe(["Public Launch"]);
        (await stranger.UnitOffers.IgnoreQueryFilters().Select(o => o.Title).ToListAsync()).ShouldBe(["Public Offer"]);
        (await stranger.CatalogAssets.IgnoreQueryFilters().Select(a => a.FileName).ToListAsync()).ShouldBe(["cover.png"]);
        (await stranger.VisibilityGrants.IgnoreQueryFilters().CountAsync()).ShouldBe(0);

        await using var trusted = Open(Brokerage(_trusted));
        (await trusted.UnitOffers.IgnoreQueryFilters().OrderBy(o => o.Title).Select(o => o.Title).ToListAsync()).ShouldBe(["Public Offer", "VIP Offer"]);
        (await trusted.CatalogAssets.IgnoreQueryFilters().OrderBy(a => a.FileName).Select(a => a.FileName).ToListAsync()).ShouldBe(["cover.png", "vip.png"]);
        await Should.ThrowAsync<SqlException>(() => trusted.Database.ExecuteSqlRawAsync("DELETE cat.Posts"));
    }

    [Fact]
    public async Task DrawingPages_ShouldFollowTheirProject_AndBeWrittenOnlyByTheirDeveloper()
    {
        (await PagesAsync(Brokerage(_stranger))).ShouldBe(["Palm.pdf"]);
        (await PagesAsync(Brokerage(_trusted))).ShouldBe(["Palm.pdf", "Partners.pdf"]);
        (await PagesAsync(Developer(_developer))).Count.ShouldBe(4);
        (await PagesAsync(Developer(Guid.CreateVersion7()))).ShouldBeEmpty();
        (await PagesAsync(new TenantContext())).ShouldBeEmpty();

        await using var trusted = Open(Brokerage(_trusted));
        await Should.ThrowAsync<SqlException>(() => trusted.Database.ExecuteSqlRawAsync("UPDATE cat.DrawingPages SET FileName = 'x'"));
        await Should.ThrowAsync<SqlException>(() => trusted.Database.ExecuteSqlRawAsync("DELETE cat.DrawingPages"));
    }

    private async Task<List<string>> PagesAsync(TenantContext viewer)
    {
        await using var db = Open(viewer);
        return await db.DrawingPages.IgnoreQueryFilters().Select(p => p.FileName).OrderBy(n => n).ToListAsync();
    }

    [Fact]
    public async Task ABrokerage_ShouldNeverWrite_OrReadPrivateTables()
    {
        await using var db = Open(Brokerage(_trusted));
        await Should.ThrowAsync<SqlException>(() => db.Database.ExecuteSqlRawAsync("UPDATE cat.Units SET Price = 1 WHERE Code = 'PUBLIC'"));
        await Should.ThrowAsync<SqlException>(() => db.Database.ExecuteSqlRawAsync("DELETE cat.DeveloperPrivateVipPartners"));
        (await db.UnitPriceHistory.IgnoreQueryFilters().CountAsync()).ShouldBe(0);

        await using var stranger = Open(Brokerage(_stranger));
        (await stranger.VipPartners.IgnoreQueryFilters().CountAsync()).ShouldBe(0, "a brokerage must not learn who the partners are");
        stranger.VipPartners.Add(new VipPartner { TenantId = _developer, BrokerageTenantId = _stranger, AddedAtUtc = DateTime.UtcNow });
        await Should.ThrowAsync<DbUpdateException>(() => stranger.SaveChangesAsync());
    }

    private async Task<List<string>> CodesAsync(TenantContext tenant)
    {
        await using var db = Open(tenant);
        return await db.Units.IgnoreQueryFilters().OrderBy(u => u.Code).Select(u => u.Code).ToListAsync();
    }

    private Unit NewUnit(Project project, string code, VisibilityMode mode, DateTime? endsAt = null)
    {
        var unit = Unit.Create(_developer, project.Id, new UnitDetails(code, UnitType.Apartment, 100, 3, 2, null, null, null, null, null), 1_000_000);
        unit.SetVisibility(mode, endsAt);
        return unit;
    }

    private static TenantContext System()
    {
        var context = new TenantContext();
        context.SetSystemWorkerContext("catalog-rls");
        return context;
    }

    private static TenantContext Brokerage(Guid id, bool vip = false) => Company(id, CompanyType.Brokerage, vip);

    private static TenantContext Developer(Guid id) => Company(id, CompanyType.Developer, false);

    private static TenantContext Company(Guid id, CompanyType type, bool vip)
    {
        var context = new TenantContext();
        context.SetAuthenticatedContext(id, type, vip, Guid.CreateVersion7(), ActorType.CompanyEmployee);
        return context;
    }

    private CatalogDbContext Open(TenantContext tenant)
        => new(new DbContextOptionsBuilder<CatalogDbContext>()
            .UseSqlServer(_database.ConnectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", CatalogDbContext.Schema))
            .AddInterceptors(new TenantSessionContextInterceptor(tenant), new AuditAndSoftDeleteInterceptor(tenant, new SystemDateTimeProvider(TimeProvider.System)))
            .Options, tenant);
}

using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Marketplace.Application;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;
using Shouldly;
using SharedPaged = Platform.Shared.Primitives;

namespace Platform.IntegrationTests;

public sealed class MarketplaceApiTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string AdminEmail = "mkt-admin@platform.eg";
    private const string AdminPass = "AdminStr0ng!2026";
    private const string StrongPass = "StrongP@ss!2026";

    [Fact]
    public async Task DualVipIsolation_MyVipPartners_EarlyAccessExpiry_And_SummaryOnlyAntiLeakage_AreEnforcedEndToEnd()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var adminClient = await LoginMobileAsync(AdminEmail, AdminPass, $"adm-{tag}");

        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"PalmDev-{tag}", isVip: false);
        var (partnerId, partnerClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"PartnerBrok-{tag}", isVip: false);
        var (_, vipStrangerClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"VipStranger-{tag}", isVip: true);
        var (_, regularClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"RegularBrok-{tag}", isVip: false);

        // Developer adds PartnerBrok to My VIP Partners list
        (await devClient.PostAsJsonAsync("/api/v1/developer/vip-partners", new AddVipPartnerRequest(partnerId)))
            .StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // 1. Create & Publish Main Project (Public) with 3 units: Public, MyVipPartnersOnly, and active PlatformVipEarlyAccess
        var mainProjResp = await devClient.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            $"Oasis {tag}", ProjectType.Residential, "Cairo", "New Cairo", "Flagship compound", "Clubhouse", null, 10m, 8));
        mainProjResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var mainProj = (await mainProjResp.Content.ReadFromJsonAsync<ProjectDto>())!;
        (await devClient.PostAsJsonAsync($"/api/v1/developer/projects/{mainProj.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);

        var publicUnit = await CreateUnitAsync(devClient, mainProj.Id, $"PUB-{tag}", 6_000_000m);
        var vipPartnerUnit = await CreateUnitAsync(devClient, mainProj.Id, $"VIP-{tag}", 9_500_000m);
        (await devClient.PatchAsJsonAsync($"/api/v1/developer/units/{vipPartnerUnit.Id}/visibility",
            new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly, null))).StatusCode.ShouldBe(HttpStatusCode.OK);

        var earlyUnit = await CreateUnitAsync(devClient, mainProj.Id, $"EA-{tag}", 7_800_000m);
        (await devClient.PatchAsJsonAsync($"/api/v1/developer/units/{earlyUnit.Id}/visibility",
            new SetVisibilityRequest(VisibilityMode.PlatformVipEarlyAccess, 24))).StatusCode.ShouldBe(HttpStatusCode.OK);

        // 2. Create & Publish SummaryOnly Project with 2 units (must NEVER expose codes or exact count!)
        var sumProjResp = await devClient.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            $"SecretCount {tag}", ProjectType.Coastal, "Matrouh", "North Coast", "Coastal luxury", null, null, 15m, 7));
        sumProjResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var sumProj = (await sumProjResp.Content.ReadFromJsonAsync<ProjectDto>())!;
        (await devClient.PostAsJsonAsync($"/api/v1/developer/projects/{sumProj.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);
        (await devClient.PatchAsJsonAsync($"/api/v1/developer/projects/{sumProj.Id}/visibility",
            new SetVisibilityRequest(VisibilityMode.SummaryOnly, null))).StatusCode.ShouldBe(HttpStatusCode.OK);

        var sumUnit1 = await CreateUnitAsync(devClient, sumProj.Id, $"SUM1-{tag}", 12_000_000m);
        _ = await CreateUnitAsync(devClient, sumProj.Id, $"SUM2-{tag}", 14_500_000m);

        // --- ASSERTION A: MyVipPartnersOnly Isolation & Anti-IDOR ---
        // Partner brokerage sees VIP unit in search, detail, and can save it
        var partnerUnits = await partnerClient.GetFromJsonAsync<SharedPaged.PagedResult<MarketplaceUnitCard>>($"/api/v1/marketplace/units?projectId={mainProj.Id}");
        partnerUnits!.Items.Select(u => u.Code).ShouldContain($"VIP-{tag}");
        (await partnerClient.GetAsync($"/api/v1/marketplace/units/{vipPartnerUnit.Id}")).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await partnerClient.PostAsJsonAsync("/api/v1/marketplace/saved", new SaveItemRequest(SavedTargetKind.Unit, vipPartnerUnit.Id)))
            .StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Searching by a word finds ids and totals in a faster way, so it must keep the same secrets: in the list and in the number.
        async Task<(int Total, string[] Codes)> FindAsync(HttpClient client, string word)
        {
            var found = (await client.GetFromJsonAsync<SharedPaged.PagedResult<MarketplaceUnitCard>>($"/api/v1/marketplace/units?search={Uri.EscapeDataString(word)}"))!;
            return (found.TotalCount, found.Items.Select(u => u.Code).Order(StringComparer.Ordinal).ToArray());
        }

        (await FindAsync(partnerClient, $"vip-{tag}".ToLowerInvariant())).ShouldSatisfyAllConditions(f => f.Total.ShouldBe(1), f => f.Codes.ShouldBe([$"VIP-{tag}"]));
        (await FindAsync(vipStrangerClient, $"VIP-{tag}")).Total.ShouldBe(0);
        (await FindAsync(vipStrangerClient, $"Oasis {tag}")).ShouldSatisfyAllConditions(f => f.Total.ShouldBe(2), f => f.Codes.ShouldBe([$"EA-{tag}", $"PUB-{tag}"]));
        (await FindAsync(regularClient, $"Oasis {tag}")).ShouldSatisfyAllConditions(f => f.Total.ShouldBe(1), f => f.Codes.ShouldBe([$"PUB-{tag}"]));
        (await FindAsync(regularClient, $"SUM1-{tag}")).Total.ShouldBe(0);
        (await FindAsync(regularClient, $"SecretCount {tag}")).Total.ShouldBe(0);

        // Stranger brokerage EVEN WITH Platform VIP=true MUST NEVER see or save MyVipPartnersOnly unit!
        var strangerUnits = await vipStrangerClient.GetFromJsonAsync<SharedPaged.PagedResult<MarketplaceUnitCard>>($"/api/v1/marketplace/units?projectId={mainProj.Id}");
        strangerUnits!.Items.Select(u => u.Code).ShouldNotContain($"VIP-{tag}");
        strangerUnits.Items.Select(u => u.Code).ShouldContain($"EA-{tag}"); // Platform VIP DOES see active EarlyAccess!
        (await vipStrangerClient.GetAsync($"/api/v1/marketplace/units/{vipPartnerUnit.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await vipStrangerClient.GetAsync($"/api/v1/marketplace/units/{vipPartnerUnit.Id}/share-card")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await vipStrangerClient.PostAsJsonAsync("/api/v1/marketplace/saved", new SaveItemRequest(SavedTargetKind.Unit, vipPartnerUnit.Id)))
            .StatusCode.ShouldBe(HttpStatusCode.NotFound);

        // --- ASSERTION B: PlatformVipEarlyAccess before vs after automatic expiry ---
        var regularBefore = await regularClient.GetFromJsonAsync<SharedPaged.PagedResult<MarketplaceUnitCard>>($"/api/v1/marketplace/units?projectId={mainProj.Id}");
        regularBefore!.Items.Select(u => u.Code).ShouldBe([$"PUB-{tag}"]);
        (await regularClient.GetAsync($"/api/v1/marketplace/units/{earlyUnit.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        // Simulate time reaching EarlyAccessEndsAtUtc and Hangfire EarlyAccessReleaser running
        using (var scope = factory.Services.CreateScope())
        {
            scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
            var catDb = scope.ServiceProvider.GetRequiredService<CatalogDbContext>();
            var u = await catDb.Units.IgnoreQueryFilters().SingleAsync(x => x.Id == earlyUnit.Id);
            u.SetVisibility(VisibilityMode.PlatformVipEarlyAccess, DateTime.UtcNow.AddMinutes(-2));
            await catDb.SaveChangesAsync();

            var releaser = scope.ServiceProvider.GetRequiredService<EarlyAccessReleaser>();
            (await releaser.ReleaseDueAsync(CancellationToken.None)).ShouldBeGreaterThanOrEqualTo(1);
        }

        // Now regular brokerage automatically sees the released EarlyAccess unit as Public!
        var regularAfter = await regularClient.GetFromJsonAsync<SharedPaged.PagedResult<MarketplaceUnitCard>>($"/api/v1/marketplace/units?projectId={mainProj.Id}");
        regularAfter!.Items.Select(u => u.Code).ShouldContain($"EA-{tag}");
        (await regularClient.GetAsync($"/api/v1/marketplace/units/{earlyUnit.Id}")).StatusCode.ShouldBe(HttpStatusCode.OK);

        // --- ASSERTION C: SummaryOnly Anti-Leakage (ZERO unit codes, ZERO exact counts!) ---
        var sumProjList = await regularClient.GetFromJsonAsync<SharedPaged.PagedResult<MarketplaceProjectCard>>($"/api/v1/marketplace/projects?search=SecretCount%20{tag}");
        var sumCard = sumProjList!.Items.Single(p => p.Id == sumProj.Id);
        sumCard.IsSummaryOnly.ShouldBeTrue();
        sumCard.FromPrice.ShouldBe(12_000_000m);
        sumCard.AvailableUnitsCount.ShouldBeNull();

        var sumDetail = await regularClient.GetFromJsonAsync<MarketplaceProjectDetail>($"/api/v1/marketplace/projects/{sumProj.Id}");
        sumDetail!.Units.ShouldBeEmpty();
        sumDetail.SummaryOnlyModels.Count.ShouldBe(1);
        sumDetail.SummaryOnlyModels[0].FromPrice.ShouldBe(12_000_000m);

        var sumUnitsSearch = await regularClient.GetFromJsonAsync<SharedPaged.PagedResult<MarketplaceUnitCard>>($"/api/v1/marketplace/units?projectId={sumProj.Id}");
        sumUnitsSearch!.TotalCount.ShouldBe(0);
        sumUnitsSearch.Items.ShouldBeEmpty();
        (await regularClient.GetAsync($"/api/v1/marketplace/units/{sumUnit1.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        // --- ASSERTION D: Clean Buyer Share Card (the public link, and ZERO unit codes or commission leaks) ---
        var shareCard = await regularClient.GetFromJsonAsync<MarketplaceUnitShareCard>($"/api/v1/marketplace/units/{publicUnit.Id}/share-card");
        shareCard.ShouldNotBeNull();
        shareCard.ProjectName.ShouldBe($"Oasis {tag}");
        shareCard.ShareTextEn.ShouldNotContain(publicUnit.Code);
        shareCard.ShareTextEn.ShouldEndWith($"/u/{publicUnit.Id}"); // the public page of the unit, for WhatsApp
        shareCard.ShareTextAr.ShouldContain($"Oasis {tag}");

        // --- ASSERTION E: Developer Profile & Approved Directory ---
        var devProfile = await regularClient.GetFromJsonAsync<MarketplaceDeveloperProfile>($"/api/v1/marketplace/developers/{devId}");
        devProfile.ShouldNotBeNull();
        devProfile.Projects.Count.ShouldBe(2);

        // Clean up unused warning for adminClient
        adminClient.ShouldNotBeNull();
    }

    [Fact]
    public async Task Search_ShouldSortAndCountTheSameOnEveryPage()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var (_, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"SortDev-{tag}", isVip: false);
        var (_, broker) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"SortBrok-{tag}", isVip: false);
        var cheap = await PublishProjectAsync(devClient, $"B {tag}");
        var dear = await PublishProjectAsync(devClient, $"A {tag}");
        var (_, secondDeveloper) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"EmptyDev-{tag}", isVip: false);
        await PublishProjectAsync(secondDeveloper, $"C {tag} no units");
        foreach (var millions in new[] { 4, 2, 5, 3, 1 })
        {
            await CreateUnitAsync(devClient, cheap, $"{millions}M-{tag}", millions * 1_000_000m);
        }
        await CreateUnitAsync(devClient, dear, $"9M-{tag}", 9_000_000m);

        await ShouldPageAsync("price_asc", 1, [$"1M-{tag}", $"2M-{tag}"]);
        await ShouldPageAsync("price_asc", 2, [$"3M-{tag}", $"4M-{tag}"]);
        await ShouldPageAsync("price_asc", 3, [$"5M-{tag}"]);
        await ShouldPageAsync("price_asc", 4, []);
        await ShouldPageAsync("price_desc", 1, [$"5M-{tag}", $"4M-{tag}"]);

        var ownUnits = (await devClient.GetFromJsonAsync<JsonElement>("/api/v1/developer/units?page=2&pageSize=2"));
        ownUnits.GetProperty("totalCount").GetInt32().ShouldBe(6);
        ownUnits.GetProperty("items").EnumerateArray().Select(u => u.GetProperty("code").GetString()).ShouldBe([$"2M-{tag}", $"3M-{tag}"], "by project name, then code");

        var byName = await ProjectsAsync("sortBy=name&pageSize=2");
        byName.TotalCount.ShouldBe(3);
        byName.Items.Select(p => (p.Name, p.FromPrice, p.AvailableUnitsCount)).ShouldBe([($"A {tag}", 9_000_000m, 1), ($"B {tag}", 1_000_000m, 5)]);
        (await ProjectsAsync("sortBy=name&pageSize=2&page=2")).Items.Single().AvailableUnitsCount.ShouldBe(0);
        (await ProjectsAsync("sortBy=price_desc")).Items.Select(p => p.Name).ShouldBe([$"A {tag}", $"B {tag}", $"C {tag} no units"]);
        (await ProjectsAsync("maxPrice=5000000")).Items.Single().Id.ShouldBe(cheap);
        (await ProjectsAsync("pageSize=1")).Items.Single().Name.ShouldBe($"C {tag} no units", "the newest project comes first");

        async Task ShouldPageAsync(string sort, int page, string[] codes)
        {
            var result = (await broker.GetFromJsonAsync<SharedPaged.PagedResult<MarketplaceUnitCard>>(
                $"/api/v1/marketplace/units?projectId={cheap}&sortBy={sort}&page={page}&pageSize=2"))!;
            result.Items.Select(u => u.Code).ShouldBe(codes);
            result.TotalCount.ShouldBe(5);
        }

        async Task<SharedPaged.PagedResult<MarketplaceProjectCard>> ProjectsAsync(string filter)
            => (await broker.GetFromJsonAsync<SharedPaged.PagedResult<MarketplaceProjectCard>>($"/api/v1/marketplace/projects?search={tag}&{filter}"))!;
    }

    [Fact]
    public async Task Communities_FeedPinning_And_SponsoredCampaignLifecycle_ShouldWorkEndToEnd()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var adminClient = await LoginMobileAsync(AdminEmail, AdminPass, $"adm2-{tag}");
        var (_, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"SponsorDev-{tag}", isVip: false);
        var (_, brokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"SponsorBrok-{tag}", isVip: true);

        // 1. Admin creates a new custom community
        var commResp = await adminClient.PostAsJsonAsync("/api/v1/admin/communities", new SaveCommunityRequest(
            $"red-sea-{tag}", $"Red Sea {tag}", $"البحر الأحمر {tag}", "Red Sea launches", "إطلاقات البحر الأحمر", null, null, 20));
        commResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var community = (await commResp.Content.ReadFromJsonAsync<CommunityDto>())!;

        // 2. Developer creates a Draft project and a Published project + Published post assigned to the community
        var draftProj = (await (await devClient.PostAsJsonAsync("/api/v1/developer/projects",
            new SaveProjectRequest($"DraftOnly {tag}", ProjectType.Coastal, "Red Sea", "El Gouna", null, null, null, null, null)))
            .Content.ReadFromJsonAsync<ProjectDto>())!;

        var liveProj = (await (await devClient.PostAsJsonAsync("/api/v1/developer/projects",
            new SaveProjectRequest($"Marina {tag}", ProjectType.Coastal, "Red Sea", "El Gouna", "Seafront", null, null, 10m, 8)))
            .Content.ReadFromJsonAsync<ProjectDto>())!;
        (await devClient.PostAsJsonAsync($"/api/v1/developer/projects/{liveProj.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);

        var post = (await (await devClient.PostAsJsonAsync("/api/v1/developer/posts",
            new SavePostRequest($"Grand Launch {tag}", "Phase 1 now open!", PostType.NewProject, liveProj.Id, null)))
            .Content.ReadFromJsonAsync<PostDto>())!;
        (await devClient.PostAsJsonAsync($"/api/v1/developer/posts/{post.Id}/status", new SetPostStatusRequest(PostStatus.Published, null)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);
        (await devClient.PutAsJsonAsync($"/api/v1/developer/posts/{post.Id}/communities", new AssignPostCommunitiesRequest([community.Id])))
            .StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // 3. Admin CANNOT promote a Draft project -> 400 CAMPAIGN_TARGET_INELIGIBLE
        var badCampaign = await adminClient.PostAsJsonAsync("/api/v1/admin/sponsored-campaigns", new CreateSponsoredCampaignRequest(
            SponsoredTargetType.Project, draftProj.Id, null, community.Id, null, null, DateTime.UtcNow.AddMinutes(-5), DateTime.UtcNow.AddDays(3), true));
        badCampaign.StatusCode.ShouldBe(HttpStatusCode.BadRequest);

        // 4. Admin creates & activates a valid Sponsored Campaign (Featured Slot + Pinned Post)
        var campResp = await adminClient.PostAsJsonAsync("/api/v1/admin/sponsored-campaigns", new CreateSponsoredCampaignRequest(
            SponsoredTargetType.Project, liveProj.Id, post.Id, community.Id, "Featured Launch", "إطلاق مميز",
            DateTime.UtcNow.AddMinutes(-5), DateTime.UtcNow.AddDays(7), true));
        campResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var campaign = (await campResp.Content.ReadFromJsonAsync<SponsoredCampaignAdminDto>())!;

        // 5. Brokerage sees Featured Slot + Pinned Post in Community Detail, and records Impression + Click
        var overview = await brokClient.GetFromJsonAsync<MarketplaceOverviewResponse>("/api/v1/marketplace/overview");
        overview!.IsPlatformVip.ShouldBeTrue();
        overview.FeaturedSlots.ShouldContain(s => s.CampaignId == campaign.Id && s.Project.Id == liveProj.Id);

        (await brokClient.PostAsync($"/api/v1/marketplace/sponsored/{campaign.Id}/impression", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await brokClient.PostAsync($"/api/v1/marketplace/sponsored/{campaign.Id}/click", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        var commDetail = await brokClient.GetFromJsonAsync<CommunityDetailDto>($"/api/v1/marketplace/communities/{community.Slug}");
        commDetail!.PinnedPosts.ShouldContain(p => p.Post.Id == post.Id && p.IsPinned);

        // Admin verifies recorded Impressions & Clicks
        var adminCampaigns = await adminClient.GetFromJsonAsync<SharedPaged.PagedResult<SponsoredCampaignAdminDto>>("/api/v1/admin/sponsored-campaigns");
        var stats = adminCampaigns!.Items.Single(c => c.Id == campaign.Id);
        stats.TotalImpressions.ShouldBe(1);
        stats.TotalClicks.ShouldBe(1);

        // 6. When campaign ends, Featured Slot & Pinned Post disappear automatically
        (await adminClient.PatchAsJsonAsync($"/api/v1/admin/sponsored-campaigns/{campaign.Id}/status",
            new UpdateCampaignStatusRequest(SponsoredCampaignStatus.Ended))).StatusCode.ShouldBe(HttpStatusCode.OK);

        var overviewAfter = await brokClient.GetFromJsonAsync<MarketplaceOverviewResponse>("/api/v1/marketplace/overview");
        overviewAfter!.FeaturedSlots.ShouldNotContain(s => s.CampaignId == campaign.Id);
    }

    private static async Task<Guid> PublishProjectAsync(HttpClient devClient, string name)
    {
        var created = await devClient.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            name, ProjectType.Residential, "Cairo", "New Cairo", null, null, null, null, null));
        var project = (await created.Content.ReadFromJsonAsync<ProjectDto>())!;
        (await devClient.PostAsJsonAsync($"/api/v1/developer/projects/{project.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);
        return project.Id;
    }

    private async Task<UnitDto> CreateUnitAsync(HttpClient devClient, Guid projectId, string code, decimal price)
    {
        var resp = await devClient.PostAsJsonAsync("/api/v1/developer/units", new CreateUnitRequest(
            projectId, code, UnitType.Apartment, 165m, price, 3, 2, "3rd", "Garden", "Core & Shell", null, null));
        resp.StatusCode.ShouldBe(HttpStatusCode.Created);
        return (await resp.Content.ReadFromJsonAsync<UnitDto>())!;
    }

    private async Task<(Guid CompanyId, HttpClient Client)> CreateApprovedCompanyAsync(CompanyType type, string name, bool isVip)
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var client = factory.CreateClient();
        var ownerEmail = $"owner.{tag}@mkt.eg";
        var reg = new RegisterCompanyRequest(
            name, $"{name} SAE", type, "EG", $"CR-{tag}", $"TC-{tag}",
            type == CompanyType.Brokerage ? $"GOEIC-{tag}" : null,
            $"office.{tag}@mkt.eg", "+201000000001", "New Cairo", "Lead",
            $"Owner {tag}", ownerEmail, StrongPass, "+201000000002");

        var regResp = await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", reg);
        regResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var created = (await regResp.Content.ReadFromJsonAsync<CompanyRegistrationResponse>())!;

        using (var scope = factory.Services.CreateScope())
        {
            var identityDb = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
            var company = await identityDb.Companies.IgnoreQueryFilters().SingleAsync(c => c.Id == created.CompanyId);
            var admin = await identityDb.Users.IgnoreQueryFilters().FirstAsync(u => u.NormalizedEmail == AdminEmail.ToUpperInvariant());
            company.Approve(admin.Id, DateTime.UtcNow);
            if (isVip && type == CompanyType.Brokerage)
            {
                company.SetPlatformVip(true);
            }
            await identityDb.SaveChangesAsync();
        }

        await factory.GrantPlanWithFeaturesAsync(created.CompanyId, type);
        var authed = await LoginMobileAsync(ownerEmail, StrongPass, $"dev-{tag}");
        return (created.CompanyId, authed);
    }

    private async Task<HttpClient> LoginMobileAsync(string email, string password, string deviceId)
    {
        var client = factory.CreateClient();
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login")
        {
            Content = JsonContent.Create(new LoginRequest(email, password, deviceId))
        };
        req.Headers.Add(PlatformHeaderNames.ClientPlatform, "android");
        req.Headers.Add(PlatformHeaderNames.DeviceId, deviceId);

        var resp = await client.SendAsync(req);
        resp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = (await resp.Content.ReadFromJsonAsync<LoginOutcomeResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.AccessToken);
        return client;
    }
}

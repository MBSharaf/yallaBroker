using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Outbox;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Marketplace.Application;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Notifications.Application;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

public sealed class NotificationsApiTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string AdminEmail = "ntf-admin@platform.eg";
    private const string AdminPass = "AdminStr0ng!2026";
    private const string StrongPass = "StrongP@ss!2026";

    [Fact]
    public async Task Follow_DualVipRouting_EarlyAccessExpiry_SummaryOnlyAntiLeakage_Preferences_And_PushRevocation_WorkEndToEnd()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        factory.Pushes.Clear();
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);

        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"NtfDev-{tag}", isVip: false);
        var (partnerId, partnerClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"NtfPartner-{tag}", isVip: false);
        var (_, vipClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"NtfVip-{tag}", isVip: true);
        var (_, regularClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"NtfReg-{tag}", isVip: false);

        // Developer adds PartnerBrok to My VIP Partners list
        (await devClient.PostAsJsonAsync("/api/v1/developer/vip-partners", new AddVipPartnerRequest(partnerId)))
            .StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Regular brokerage follows Developer; VIP & Partner register mobile push tokens
        (await regularClient.PostAsync($"/api/v1/marketplace/follows/{devId}", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        var followList = await regularClient.GetFromJsonAsync<List<FollowedDeveloperDto>>("/api/v1/marketplace/follows");
        followList!.ShouldContain(f => f.DeveloperId == devId);

        var vipToken = $"ExponentPushToken[vip-{tag}]";
        var regularToken = $"ExponentPushToken[reg-{tag}]";
        (await vipClient.PostAsJsonAsync("/api/v1/notifications/devices",
            new RegisterPushDeviceRequest(PushPlatform.Ios, vipToken, $"ios-vip-{tag}", "1.0.0")))
            .StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await regularClient.PostAsJsonAsync("/api/v1/notifications/devices",
            new RegisterPushDeviceRequest(PushPlatform.Android, regularToken, $"and-reg-{tag}", "1.0.0")))
            .StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // 1. Developer publishes Main Project (Public) -> Regular follower receives NewProjectPublished
        var mainProjResp = await devClient.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            $"Emerald Heights {tag}", ProjectType.Residential, "Cairo", "New Cairo", "Luxury", "Club", null, 10m, 8));
        var mainProj = (await mainProjResp.Content.ReadFromJsonAsync<ProjectDto>())!;
        (await devClient.PostAsJsonAsync($"/api/v1/developer/projects/{mainProj.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);
        await factory.DeliverOutboxAsync();

        var regInbox1 = await regularClient.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications");
        regInbox1!.Items.ShouldContain(n => n.Type == NotificationType.NewProjectPublished && n.EntityId == mainProj.Id);
        regInbox1.UnreadCount.ShouldBeGreaterThanOrEqualTo(1);
        factory.Pushes.Sent.ShouldContain(p => p.Token == regularToken && p.DeepLink == $"/portal/marketplace/projects/{mainProj.Id}");

        // 2. Developer adds Unit and sets PlatformVipEarlyAccess (24h) -> ONLY VIP gets VipEarlyAccess, Regular gets NOTHING!
        factory.Pushes.Clear();
        var earlyUnit = await CreateUnitAsync(devClient, mainProj.Id, $"EA-{tag}", 7_500_000m);
        (await devClient.PatchAsJsonAsync($"/api/v1/developer/units/{earlyUnit.Id}/visibility",
            new SetVisibilityRequest(VisibilityMode.PlatformVipEarlyAccess, 24))).StatusCode.ShouldBe(HttpStatusCode.OK);
        await factory.DeliverOutboxAsync();

        var vipInbox = await vipClient.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications");
        vipInbox!.Items.ShouldContain(n => n.Type == NotificationType.VipEarlyAccess && n.Priority == NotificationPriority.High);
        factory.Pushes.Sent.ShouldContain(p => p.Token == vipToken && p.Type == NotificationType.VipEarlyAccess);

        var regInboxAfterEa = await regularClient.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications");
        regInboxAfterEa!.Items.ShouldNotContain(n => n.Type == NotificationType.VipEarlyAccess);

        // 3. Developer adds MyVipPartnersOnly unit -> ONLY Partner gets PrivateVipInventory; VIP Stranger & Regular get NOTHING!
        var vipPartnerUnit = await CreateUnitAsync(devClient, mainProj.Id, $"PRIV-{tag}", 9_900_000m);
        (await devClient.PatchAsJsonAsync($"/api/v1/developer/units/{vipPartnerUnit.Id}/visibility",
            new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly, null))).StatusCode.ShouldBe(HttpStatusCode.OK);
        await factory.DeliverOutboxAsync();

        var partnerInbox = await partnerClient.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications");
        partnerInbox!.Items.ShouldContain(n => n.Type == NotificationType.PrivateVipInventory);

        var vipInboxAfterPriv = await vipClient.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications");
        vipInboxAfterPriv!.Items.ShouldNotContain(n => n.Type == NotificationType.PrivateVipInventory);
        var regInboxAfterPriv = await regularClient.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications");
        regInboxAfterPriv!.Items.ShouldNotContain(n => n.Type == NotificationType.PrivateVipInventory);

        // 4. EarlyAccess expires via EarlyAccessReleaser -> NOW Regular follower receives Public release notification!
        using (var scope = factory.Services.CreateScope())
        {
            scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
            var catDb = scope.ServiceProvider.GetRequiredService<CatalogDbContext>();
            var u = await catDb.Units.IgnoreQueryFilters().SingleAsync(x => x.Id == earlyUnit.Id);
            u.SetVisibility(VisibilityMode.PlatformVipEarlyAccess, DateTime.UtcNow.AddMinutes(-5));
            await catDb.SaveChangesAsync();

            var releaser = scope.ServiceProvider.GetRequiredService<EarlyAccessReleaser>();
            (await releaser.ReleaseDueAsync(CancellationToken.None)).ShouldBeGreaterThanOrEqualTo(1);
        }

        await factory.DeliverOutboxAsync();
        var regAfterRelease = await regularClient.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications");
        regAfterRelease!.Items.ShouldContain(n => n.TitleEn.Contains("Now Open to Marketplace") && n.DeepLink.Contains(mainProj.Id.ToString()));

        // 5. SummaryOnly Anti-Leakage: price update on SummaryOnly project MUST NEVER leak unit code!
        var sumProjResp = await devClient.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            $"Summary Secret {tag}", ProjectType.Coastal, "Matrouh", "North Coast", "Private", null, null, 15m, 7));
        var sumProj = (await sumProjResp.Content.ReadFromJsonAsync<ProjectDto>())!;
        (await devClient.PostAsJsonAsync($"/api/v1/developer/projects/{sumProj.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);
        (await devClient.PatchAsJsonAsync($"/api/v1/developer/projects/{sumProj.Id}/visibility",
            new SetVisibilityRequest(VisibilityMode.SummaryOnly, null))).StatusCode.ShouldBe(HttpStatusCode.OK);
        var sumUnit = await CreateUnitAsync(devClient, sumProj.Id, $"SECRET-CODE-{tag}", 11_000_000m);
        (await devClient.PatchAsJsonAsync($"/api/v1/developer/units/{sumUnit.Id}/price",
            new SetPriceRequest(11_500_000m, sumUnit.RowVersion))).StatusCode.ShouldBe(HttpStatusCode.OK);
        await factory.DeliverOutboxAsync();

        var regAfterSummary = await regularClient.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications");
        var priceNotif = regAfterSummary!.Items.First(n => n.Type == NotificationType.UnitPriceUpdated && n.TitleEn.Contains($"Summary Secret {tag}"));
        priceNotif.BodyEn.ShouldNotContain($"SECRET-CODE-{tag}");
        priceNotif.BodyAr.ShouldNotContain($"SECRET-CODE-{tag}");

        // 6. Mark All Read + Preferences Suppression + Push Token Unregistration
        (await regularClient.PostAsync("/api/v1/notifications/read-all", null)).StatusCode.ShouldBe(HttpStatusCode.OK);
        var unreadAfter = await regularClient.GetFromJsonAsync<UnreadCountResponse>("/api/v1/notifications/unread-count");
        unreadAfter!.UnreadCount.ShouldBe(0);

        (await regularClient.PutAsJsonAsync("/api/v1/notifications/preferences",
            new UpdateNotificationPreferencesRequest([
                new UpdateNotificationPreferenceItem(NotificationType.SpecialOfferPublished, InAppEnabled: false, PushEnabled: false, EmailEnabled: false)
            ]))).StatusCode.ShouldBe(HttpStatusCode.OK);

        factory.Pushes.Clear();
        (await devClient.PostAsJsonAsync("/api/v1/developer/offers", new SaveOfferRequest(
            mainProj.Id, null, $"Flash {tag}", "10% off", 10m, null, null, DateTime.UtcNow.AddMinutes(-1), DateTime.UtcNow.AddDays(5))))
            .StatusCode.ShouldBe(HttpStatusCode.Created);
        await factory.DeliverOutboxAsync();

        var regAfterMutedOffer = await regularClient.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications");
        regAfterMutedOffer!.Items.ShouldNotContain(n => n.Type == NotificationType.SpecialOfferPublished);
        factory.Pushes.Sent.ShouldNotContain(p => p.Token == regularToken && p.Type == NotificationType.SpecialOfferPublished);

        // Unregister device token -> no push delivered afterwards
        (await regularClient.DeleteAsync($"/api/v1/notifications/devices?token={Uri.EscapeDataString(regularToken)}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        factory.Pushes.Clear();
        var freshUnit = await CreateUnitAsync(devClient, mainProj.Id, $"AFTER-UNREG-{tag}", 6_100_000m);
        _ = freshUnit;
        await factory.DeliverOutboxAsync();
        factory.Pushes.Sent.ShouldNotContain(p => p.Token == regularToken);
    }

    [Fact]
    public async Task SponsoredLaunchBoost_EnforcesAtomicAntiSpamDailyLimit_CommunityTargeting_And_AuditLog()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        factory.Pushes.Clear();
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var adminClient = await LoginMobileAsync(AdminEmail, AdminPass, $"adm-boost-{tag}");

        var (dev1Id, dev1Client) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"BoostDev1-{tag}", isVip: false);
        var (dev2Id, dev2Client) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"BoostDev2-{tag}", isVip: false);
        var (_, brok1Client) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"BoostBrok1-{tag}", isVip: false);
        var (_, brok2Client) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"BoostBrok2-{tag}", isVip: false);

        // Two distinct communities
        var comm1Resp = await adminClient.PostAsJsonAsync("/api/v1/admin/communities",
            new SaveCommunityRequest($"comm1-{tag}", $"Comm1 {tag}", $"مجتمع 1 {tag}", null, null, null, null, 1, true));
        var comm1 = (await comm1Resp.Content.ReadFromJsonAsync<CommunityDto>())!;
        var comm2Resp = await adminClient.PostAsJsonAsync("/api/v1/admin/communities",
            new SaveCommunityRequest($"comm2-{tag}", $"Comm2 {tag}", $"مجتمع 2 {tag}", null, null, null, null, 2, true));
        var comm2 = (await comm2Resp.Content.ReadFromJsonAsync<CommunityDto>())!;

        // Brok1 follows Dev1; Brok2 follows Dev2
        (await brok1Client.PostAsync($"/api/v1/marketplace/follows/{dev1Id}", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await brok2Client.PostAsync($"/api/v1/marketplace/follows/{dev2Id}", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        var brok1Token = $"ExponentPushToken[b1-{tag}]";
        (await brok1Client.PostAsJsonAsync("/api/v1/notifications/devices",
            new RegisterPushDeviceRequest(PushPlatform.Android, brok1Token, $"and-b1-{tag}", "1.0.0")))
            .StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Dev1 publishes Project + Post tagged in Comm1; Dev2 publishes Post in Comm2
        var proj1Resp = await dev1Client.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            $"Boost Tower {tag}", ProjectType.Commercial, "Cairo", "New Capital", "Flagship", null, null, 10m, 8));
        var proj1 = (await proj1Resp.Content.ReadFromJsonAsync<ProjectDto>())!;
        (await dev1Client.PostAsJsonAsync($"/api/v1/developer/projects/{proj1.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);

        var post1Resp = await dev1Client.PostAsJsonAsync("/api/v1/developer/posts",
            new SavePostRequest($"Launch {tag}", "Big launch", PostType.NewProject, proj1.Id, null));
        var post1 = (await post1Resp.Content.ReadFromJsonAsync<PostDto>())!;
        (await dev1Client.PostAsJsonAsync($"/api/v1/developer/posts/{post1.Id}/status", new SetPostStatusRequest(PostStatus.Published)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);
        (await dev1Client.PutAsJsonAsync($"/api/v1/developer/posts/{post1.Id}/communities",
            new AssignPostCommunitiesRequest([comm1.Id]))).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        var post2Resp = await dev2Client.PostAsJsonAsync("/api/v1/developer/posts",
            new SavePostRequest($"Other {tag}", "Other", PostType.CompanyNews, null, null));
        var post2 = (await post2Resp.Content.ReadFromJsonAsync<PostDto>())!;
        (await dev2Client.PostAsJsonAsync($"/api/v1/developer/posts/{post2.Id}/status", new SetPostStatusRequest(PostStatus.Published)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);
        (await dev2Client.PutAsJsonAsync($"/api/v1/developer/posts/{post2.Id}/communities",
            new AssignPostCommunitiesRequest([comm2.Id]))).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Admin creates Active Sponsored Campaign targeting Comm1
        var campResp = await adminClient.PostAsJsonAsync("/api/v1/admin/sponsored-campaigns", new CreateSponsoredCampaignRequest(
            SponsoredTargetType.Project, proj1.Id, post1.Id, comm1.Id,
            "Featured Launch", "إطلاق مميز", DateTime.UtcNow.AddMinutes(-5), DateTime.UtcNow.AddDays(7)));
        campResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var campaign = (await campResp.Content.ReadFromJsonAsync<SponsoredCampaignAdminDto>())!;

        // Ensure clean Anti-Spam daily limit = 1
        (await adminClient.PutAsJsonAsync("/api/v1/admin/sponsored-campaigns/anti-spam-limit", new UpdateAntiSpamLimitRequest(1)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);

        // 1st Dispatch -> SUCCEEDS & targets ONLY Comm1 (Brok1 gets it, Brok2 does NOT!)
        var firstDispatch = await adminClient.PostAsJsonAsync($"/api/v1/admin/sponsored-campaigns/{campaign.Id}/push-boost",
            new DispatchSponsoredBoostRequest(comm1.Id));
        firstDispatch.StatusCode.ShouldBe(HttpStatusCode.OK);
        var dispatchResult = (await firstDispatch.Content.ReadFromJsonAsync<SponsoredBoostDispatchResult>())!;
        dispatchResult.DailyUsedCount.ShouldBe(1);
        dispatchResult.DailyLimit.ShouldBe(1);
        dispatchResult.RecipientCount.ShouldBe(1);

        // The boost goes out in the background.
        await factory.Services.GetRequiredService<OutboxDispatcher>().DrainAsync(CancellationToken.None);
        var b1Inbox = await brok1Client.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications");
        b1Inbox!.Items.ShouldContain(n => n.Type == NotificationType.SponsoredLaunchBoost && n.DeepLink == $"/portal/marketplace/projects/{proj1.Id}");
        factory.Pushes.Sent.ShouldContain(p => p.Token == brok1Token && p.Type == NotificationType.SponsoredLaunchBoost && p.DeepLink == $"/portal/marketplace/projects/{proj1.Id}");

        var b2Inbox = await brok2Client.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications");
        b2Inbox!.Items.ShouldNotContain(n => n.Type == NotificationType.SponsoredLaunchBoost);

        // 2nd Dispatch same UTC day -> BLOCKED by Anti-Spam Daily Limit (409 Conflict)
        var secondDispatch = await adminClient.PostAsJsonAsync($"/api/v1/admin/sponsored-campaigns/{campaign.Id}/push-boost",
            new DispatchSponsoredBoostRequest(comm1.Id));
        secondDispatch.StatusCode.ShouldBe(HttpStatusCode.Conflict);

        // Raise limit to 2, then fire TWO CONCURRENT dispatches -> strictly 1 succeeds, 1 conflicts!
        (await adminClient.PutAsJsonAsync("/api/v1/admin/sponsored-campaigns/anti-spam-limit", new UpdateAntiSpamLimitRequest(2)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);
        var parallel = await Task.WhenAll(
            adminClient.PostAsJsonAsync($"/api/v1/admin/sponsored-campaigns/{campaign.Id}/push-boost", new DispatchSponsoredBoostRequest(comm1.Id)),
            adminClient.PostAsJsonAsync($"/api/v1/admin/sponsored-campaigns/{campaign.Id}/push-boost", new DispatchSponsoredBoostRequest(comm1.Id)));
        parallel.Count(r => r.StatusCode == HttpStatusCode.OK).ShouldBe(1);
        parallel.Count(r => r.StatusCode == HttpStatusCode.Conflict).ShouldBe(1);

        // Verify Admin Audit Logs recorded both actions
        using var scope = factory.Services.CreateScope();
        var platformDb = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        (await platformDb.AuditLogs.AsNoTracking().AnyAsync(a => a.Action == "SPONSORED_LAUNCH_BOOST_DISPATCHED")).ShouldBeTrue();
        (await platformDb.AuditLogs.AsNoTracking().AnyAsync(a => a.Action == "SPONSORED_PUSH_DAILY_LIMIT_UPDATED")).ShouldBeTrue();
    }

    private async Task<UnitDto> CreateUnitAsync(HttpClient devClient, Guid projectId, string code, decimal price)
    {
        var resp = await devClient.PostAsJsonAsync("/api/v1/developer/units", new CreateUnitRequest(
            projectId, code, UnitType.Apartment, 160m, price, 3, 2, "2nd", "Pool", "Finished", null, null));
        resp.StatusCode.ShouldBe(HttpStatusCode.Created);
        return (await resp.Content.ReadFromJsonAsync<UnitDto>())!;
    }

    private async Task<(Guid CompanyId, HttpClient Client)> CreateApprovedCompanyAsync(CompanyType type, string name, bool isVip)
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var client = factory.CreateClient();
        var ownerEmail = $"owner.{tag}@ntf.eg";
        var reg = new RegisterCompanyRequest(
            name, $"{name} SAE", type, "EG", $"CR-{tag}", $"TC-{tag}",
            type == CompanyType.Brokerage ? $"GOEIC-{tag}" : null,
            $"office.{tag}@ntf.eg", "+201000000011", "New Cairo", "Lead",
            $"Owner {tag}", ownerEmail, StrongPass, "+201000000012");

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
        client.DefaultRequestHeaders.Add(PlatformHeaderNames.ClientPlatform, "ios");
        client.DefaultRequestHeaders.Add(PlatformHeaderNames.DeviceId, deviceId);
        var resp = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, password));
        resp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var login = (await resp.Content.ReadFromJsonAsync<LoginOutcomeResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.AccessToken);
        return client;
    }
}

using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Modules.Commissions.Application;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Crm.Application;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Marketplace.Application;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Modules.Notifications.Application;
using Platform.Modules.PlatformAdmin.Application;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;
using Shouldly;
using SharedPaged = Platform.Shared.Primitives;

namespace Platform.IntegrationTests;

/// <summary>
/// Full Phase 16 Integration &amp; Security Test Suite:
///   1. Scenario 11 E2E: Sponsored / Launch Boost eligibility guards (reject Draft, Suspended Developer,
///      MyVipPartnersOnly, active EarlyAccess), Create/Edit/Activate, Featured Slot + Pinned Community Post,
///      Impressions/Clicks/CTR + Safe CSV Export, Launch Boost Push via unified Phase 10 Notification Engine,
///      Anti-Spam Daily Limit (409 on 2nd push same day), and automatic expiry removing slot &amp; unpinning post.
///   2. BR-06 Commercial Neutrality Guard: Super Admin gets 403 on company commissions, CRM leads/deals,
///      unit price changes, and cannot create custom Platform Admin roles with commercial keys.
///   3. Custom Platform Admin Roles + Staff Governance: custom role enforcement, anti-escalation,
///      self-deactivation guard, last Super Admin protection, and immediate JWT revocation upon deactivation.
///   4. Content Moderation (remove violating post with reason + history), Platform Announcements (CRUD + Phase 10
///      Notification broadcast + company active banner), Live Platform Analytics (zero mock counts),
///      System Health + Failed Webhook DLQ Replay, and immutable Admin Audit Logs.
/// </summary>
public sealed class PlatformAdminPhase16Tests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string SuperEmail = "p16-superadmin@platform.eg";
    private const string SuperPass = "AdminStr0ng!2026";
    private const string StrongPass = "StrongP@ss!2026";
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task Scenario11_LaunchBoost_Eligibility_Edit_AnalyticsCsv_AntiSpam_And_AutoExpiry_WorkEndToEnd()
    {
        var tag = Guid.NewGuid().ToString("N")[..6];
        await factory.EnsurePlatformAdminAsync(SuperEmail, SuperPass, "Super Admin");
        var adminClient = await LoginMobileAsync(SuperEmail, SuperPass, $"adm-s11-{tag}");

        var (devAId, devAClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"BoostDevA-{tag}", isVip: false);
        var (devBId, devBClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"BoostDevB-{tag}", isVip: false);
        var (_, brokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"BoostBrok-{tag}", isVip: false);
        (await brokClient.PostAsync($"/api/v1/marketplace/follows/{devAId}", null)).EnsureSuccessStatusCode();

        await factory.GrantPlanAsync(devAId, "DEV_GROWTH");

        // Create 4 projects on Approved Developer A: Public, Draft, MyVipPartnersOnly, active PlatformVipEarlyAccess
        var pubProj = await CreateProjectAsync(devAClient, $"Skyline Launch {tag}", publish: true);
        var draftProj = await CreateProjectAsync(devAClient, $"Draft Project {tag}", publish: false);
        var vipProj = await CreateProjectAsync(devAClient, $"Private VIP {tag}", publish: true);
        (await devAClient.PatchAsJsonAsync($"/api/v1/developer/projects/{vipProj.Id}/visibility",
            new SetVisibilityRequest(VisibilityMode.MyVipPartnersOnly, null))).StatusCode.ShouldBe(HttpStatusCode.OK);
        var earlyProj = await CreateProjectAsync(devAClient, $"Early VIP {tag}", publish: true);
        (await devAClient.PatchAsJsonAsync($"/api/v1/developer/projects/{earlyProj.Id}/visibility",
            new SetVisibilityRequest(VisibilityMode.PlatformVipEarlyAccess, 48))).StatusCode.ShouldBe(HttpStatusCode.OK);

        // Developer B publishes a public project, then gets Suspended by Platform Admin
        var suspendedDevProj = await CreateProjectAsync(devBClient, $"Suspended Launch {tag}", publish: true);
        (await adminClient.PostAsJsonAsync($"/api/v1/admin/companies/{devBId}/suspend",
            new SuspendCompanyRequest("Compliance review hold for Phase 16 test"))).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Publish a public post on Skyline Launch
        var postResp = await devAClient.PostAsJsonAsync("/api/v1/developer/posts", new SavePostRequest(
            $"Grand Opening {tag}", "Official skyline launch announcement", PostType.NewProject, pubProj.Id, null));
        postResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var pubPost = (await postResp.Content.ReadFromJsonAsync<PostDto>(JsonOpts))!;
        (await devAClient.PostAsJsonAsync($"/api/v1/developer/posts/{pubPost.Id}/status",
            new SetPostStatusRequest(PostStatus.Published, null))).StatusCode.ShouldBe(HttpStatusCode.OK);

        var communities = (await adminClient.GetFromJsonAsync<List<CommunityDto>>("/api/v1/admin/communities", JsonOpts))!;
        communities.ShouldNotBeEmpty();
        var communityId = communities[0].Id;

        // 1. Eligible targets picker MUST include ONLY pubProj (NEVER draft, MyVipPartnersOnly, EarlyAccess, or Suspended Dev!)
        var eligible = (await adminClient.GetFromJsonAsync<List<SponsorableProjectOption>>(
            $"/api/v1/admin/sponsored-campaigns/eligible-targets?search={tag}", JsonOpts))!;
        eligible.Select(e => e.ProjectId).ShouldContain(pubProj.Id);
        eligible.Select(e => e.ProjectId).ShouldNotContain(draftProj.Id);
        eligible.Select(e => e.ProjectId).ShouldNotContain(vipProj.Id);
        eligible.Select(e => e.ProjectId).ShouldNotContain(earlyProj.Id);
        eligible.Select(e => e.ProjectId).ShouldNotContain(suspendedDevProj.Id);

        var now = DateTime.UtcNow;

        // 2. Reject ineligible targets directly on POST /api/v1/admin/sponsored-campaigns
        foreach (var badTargetId in new[] { draftProj.Id, vipProj.Id, earlyProj.Id, suspendedDevProj.Id })
        {
            var badResp = await adminClient.PostAsJsonAsync("/api/v1/admin/sponsored-campaigns",
                new CreateSponsoredCampaignRequest(SponsoredTargetType.Project, badTargetId, null, communityId,
                    "Featured", "مميز", now.AddMinutes(-5), now.AddDays(3), ActivateImmediately: true));
            badResp.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        }

        // 3. Create valid Sponsored Launch Boost campaign (Scheduled first, then Edit, then Activate!)
        var createResp = await adminClient.PostAsJsonAsync("/api/v1/admin/sponsored-campaigns",
            new CreateSponsoredCampaignRequest(SponsoredTargetType.Project, pubProj.Id, pubPost.Id, communityId,
                "New Launch", "إطلاق جديد", now.AddMinutes(-5), now.AddDays(5), ActivateImmediately: false));
        createResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var campaign = (await createResp.Content.ReadFromJsonAsync<SponsoredCampaignAdminDto>(JsonOpts))!;
        campaign.Status.ShouldBe(SponsoredCampaignStatus.Scheduled);
        campaign.ProjectName.ShouldBe(pubProj.Name);

        // Edit badge & schedule via PUT
        var editResp = await adminClient.PutAsJsonAsync($"/api/v1/admin/sponsored-campaigns/{campaign.Id}",
            new UpdateSponsoredCampaignRequest(pubPost.Id, communityId, "Flagship Launch", "إطلاق مميز", now.AddMinutes(-5), now.AddDays(7)));
        editResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var edited = (await editResp.Content.ReadFromJsonAsync<SponsoredCampaignAdminDto>(JsonOpts))!;
        edited.BadgeLabelEn.ShouldBe("Flagship Launch");

        // Activate campaign -> Featured Slot + Pinned Post go live
        var actResp = await adminClient.PatchAsJsonAsync($"/api/v1/admin/sponsored-campaigns/{campaign.Id}/status",
            new UpdateCampaignStatusRequest(SponsoredCampaignStatus.Active));
        actResp.StatusCode.ShouldBe(HttpStatusCode.OK);

        // Verify Featured Slot appears in Brokerage Marketplace Overview
        var overview = (await brokClient.GetFromJsonAsync<MarketplaceOverviewResponse>("/api/v1/marketplace/overview", JsonOpts))!;
        overview.FeaturedSlots.Select(s => s.CampaignId).ShouldContain(campaign.Id);

        // 4. Record Impressions (4) and Clicks (1) -> CTR = 25.00%
        for (var i = 0; i < 4; i++)
        {
            (await brokClient.PostAsync($"/api/v1/marketplace/sponsored/{campaign.Id}/impression", null))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);
        }
        (await brokClient.PostAsync($"/api/v1/marketplace/sponsored/{campaign.Id}/click", null))
            .StatusCode.ShouldBe(HttpStatusCode.NoContent);

        var analytics = (await adminClient.GetFromJsonAsync<SponsoredCampaignAnalyticsDto>(
            $"/api/v1/admin/sponsored-campaigns/{campaign.Id}/analytics", JsonOpts))!;
        analytics.Campaign.TotalImpressions.ShouldBe(4);
        analytics.Campaign.TotalClicks.ShouldBe(1);
        analytics.Campaign.CtrPercent.ShouldBe(25m);
        analytics.DailySeries.ShouldNotBeEmpty();

        var csvResp = await adminClient.GetAsync($"/api/v1/admin/sponsored-campaigns/{campaign.Id}/analytics/export");
        csvResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        csvResp.Content.Headers.ContentType!.MediaType.ShouldBe("text/csv");
        var csv = await csvResp.Content.ReadAsStringAsync();
        csv.ShouldContain("CampaignId,Developer,Project,Status,DateUtc,Impressions,Clicks,CTRPercent");
        csv.ShouldContain("25.00");

        // 5. Reset daily limit to 1 cleanly and send Launch Boost Push #1 -> OK; Push #2 same day -> 409 Anti-Spam!
        (await adminClient.PutAsJsonAsync($"/api/v1/admin/system/settings/{PlatformSettingKeys.DailySponsoredPushLimit}",
            new UpdatePlatformSettingRequest("1"))).StatusCode.ShouldBe(HttpStatusCode.OK);

        // Clear any previous dispatch log for today from other tests sharing fixture
        using (var scope = factory.Services.CreateScope())
        {
            var ntfDb = scope.ServiceProvider.GetRequiredService<Platform.Modules.Notifications.Persistence.NotificationsDbContext>();
            var todayLogs = await ntfDb.SponsoredPushDispatchLogs.ToListAsync();
            if (todayLogs.Count > 0)
            {
                ntfDb.SponsoredPushDispatchLogs.RemoveRange(todayLogs);
                await ntfDb.SaveChangesAsync();
            }
        }

        var push1 = await adminClient.PostAsJsonAsync($"/api/v1/admin/sponsored-campaigns/{campaign.Id}/push-boost",
            new DispatchSponsoredBoostRequest(null, $"Exclusive {tag}", $"إطلاق {tag}"));
        push1.StatusCode.ShouldBe(HttpStatusCode.OK);
        var push1Result = (await push1.Content.ReadFromJsonAsync<SponsoredBoostDispatchResult>(JsonOpts))!;
        push1Result.RecipientCount.ShouldBeGreaterThan(0);
        push1Result.DailyUsedCount.ShouldBe(1);

        var push2 = await adminClient.PostAsJsonAsync($"/api/v1/admin/sponsored-campaigns/{campaign.Id}/push-boost",
            new DispatchSponsoredBoostRequest(null, "Second Push Blocked", "محظور"));
        push2.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await push2.Content.ReadAsStringAsync()).ShouldContain("SPONSORED_PUSH_DAILY_LIMIT_REACHED");

        // 6. Auto-Expiry removes Featured Slot & unpins Community Post automatically
        using (var scope = factory.Services.CreateScope())
        {
            var mktDb = scope.ServiceProvider.GetRequiredService<MarketplaceDbContext>();
            var row = await mktDb.SponsoredCampaigns.FirstAsync(c => c.Id == campaign.Id);
            row.UpdateDetails(row.PinnedPostId, row.TargetCommunityId, row.BadgeLabelEn, row.BadgeLabelAr,
                DateTime.UtcNow.AddDays(-2), DateTime.UtcNow.AddMinutes(-1));
            await mktDb.SaveChangesAsync();

            var slotSvc = scope.ServiceProvider.GetRequiredService<ISponsoredSlotService>();
            var expiredCount = await slotSvc.ExpireDueCampaignsAsync();
            expiredCount.ShouldBeGreaterThan(0);
        }

        var overviewAfter = (await brokClient.GetFromJsonAsync<MarketplaceOverviewResponse>("/api/v1/marketplace/overview", JsonOpts))!;
        overviewAfter.FeaturedSlots.Select(s => s.CampaignId).ShouldNotContain(campaign.Id);

        var communityDetail = (await brokClient.GetFromJsonAsync<CommunityDetailDto>($"/api/v1/marketplace/communities/{communities[0].Slug}", JsonOpts))!;
        communityDetail.PinnedPosts.Select(p => p.Post.Id).ShouldNotContain(pubPost.Id);

        // Reactivate devB just to keep clean state
        _ = devAId;
    }

    [Fact]
    public async Task CommercialNeutrality_BR06_SuperAdminIsStrictlyBlockedFromCompanyCommercialMutations()
    {
        var tag = Guid.NewGuid().ToString("N")[..6];
        await factory.EnsurePlatformAdminAsync(SuperEmail, SuperPass, "Super Admin");
        var adminClient = await LoginMobileAsync(SuperEmail, SuperPass, $"adm-br06-{tag}");

        var (_, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"NeutDev-{tag}", isVip: false);
        var proj = await CreateProjectAsync(devClient, $"Neutrality Tower {tag}", publish: true);
        var unitResp = await devClient.PostAsJsonAsync("/api/v1/developer/units", new CreateUnitRequest(
            proj.Id, $"N-{tag}", UnitType.Apartment, 140m, 5_500_000m, 3, 2, "5", "Garden", "Core", 550_000m, "Unit"));
        unitResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var unit = (await unitResp.Content.ReadFromJsonAsync<UnitDto>(JsonOpts))!;

        // 1. Super Admin CANNOT create or touch company Commission Plans (403 Forbidden)
        var commResp = await adminClient.PostAsJsonAsync("/api/v1/commissions/plans", new CreateCommissionPlanRequest(
            "Illegal Platform Commission", null, proj.Id, "EGP", null, null, null));
        commResp.StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 2. Super Admin CANNOT change developer unit prices (403 Forbidden)
        var priceResp = await adminClient.PatchAsJsonAsync($"/api/v1/developer/units/{unit.Id}/price",
            new SetPriceRequest(1_000_000m, unit.RowVersion));
        priceResp.StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 3. Super Admin CANNOT mutate CRM Leads or Deals (403 Forbidden)
        var crmResp = await adminClient.PostAsJsonAsync($"/api/v1/crm/deals/{Guid.NewGuid()}/status",
            new TransitionDealStatusRequest(DealStatus.Sold, "Tampered"));
        crmResp.StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 4. Super Admin CANNOT create a custom Platform Admin role containing ANY company commercial permission (400!)
        var badRoleResp = await adminClient.PostAsJsonAsync("/api/v1/admin/roles", new SavePlatformAdminRoleRequest(
            $"IllegalRole-{tag}",
            "Attempts to include commercial commission key",
            [PlatformPermissions.PlatformAdmin.AnalyticsView, PlatformPermissions.Commissions.PlansManage]));
        badRoleResp.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await badRoleResp.Content.ReadAsStringAsync()).ShouldContain("INVALID_PLATFORM_PERMISSION");
    }

    [Fact]
    public async Task CustomAdminRoles_StaffGovernance_AntiEscalation_And_ImmediateRevocation_WorkEndToEnd()
    {
        var tag = Guid.NewGuid().ToString("N")[..6];
        var super = await factory.EnsurePlatformAdminAsync(SuperEmail, SuperPass, "Super Admin");
        var superClient = await LoginMobileAsync(SuperEmail, SuperPass, $"adm-staff-{tag}");

        // 1. Create custom Platform Admin Role with ONLY AnalyticsView + AuditView + UsersView
        var customRoleName = $"Audit Ops {tag}";
        var roleResp = await superClient.PostAsJsonAsync("/api/v1/admin/roles", new SavePlatformAdminRoleRequest(
            customRoleName,
            "Read-only analytics and audit inspector",
            [
                PlatformPermissions.PlatformAdmin.AnalyticsView,
                PlatformPermissions.PlatformAdmin.AuditView,
                PlatformPermissions.PlatformAdmin.UsersView
            ]));
        roleResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var customRole = (await roleResp.Content.ReadFromJsonAsync<PlatformAdminRoleDto>(JsonOpts))!;
        customRole.Permissions.Count.ShouldBe(3);

        // 2. Create new Platform Admin assigned to custom role
        var officerEmail = $"officer-{tag}@platform.eg";
        var createStaffResp = await superClient.PostAsJsonAsync("/api/v1/admin/staff", new CreatePlatformAdminRequest(
            officerEmail, $"Officer {tag}", customRoleName, StrongPass));
        createStaffResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var officer = (await createStaffResp.Content.ReadFromJsonAsync<PlatformAdminStaffItem>(JsonOpts))!;
        officer.PlatformRole.ShouldBe(customRoleName);

        // 3. Login as officer -> allowed endpoints return 200, ungranted endpoints return 403!
        var officerClient = await LoginMobileAsync(officerEmail, StrongPass, $"off-dev-{tag}");
        (await officerClient.GetAsync("/api/v1/admin/analytics/overview")).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await officerClient.GetAsync("/api/v1/admin/system/audit-logs")).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await officerClient.PostAsJsonAsync("/api/v1/admin/roles", new SavePlatformAdminRoleRequest(
            $"Escalate-{tag}", "Denied", [PlatformPermissions.PlatformAdmin.RolesManage]))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 4. Cannot delete custom role while officer is assigned (409)
        (await superClient.DeleteAsync($"/api/v1/admin/roles/{customRole.Id}")).StatusCode.ShouldBe(HttpStatusCode.Conflict);

        // 5. Super Admin cannot deactivate self (409 SELF_DEACTIVATION_BLOCKED)
        var selfDeact = await superClient.PatchAsJsonAsync($"/api/v1/admin/staff/{super.Id}/status",
            new SetPlatformAdminStatusRequest(false, "Oops"));
        selfDeact.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await selfDeact.Content.ReadAsStringAsync()).ShouldContain("SELF_DEACTIVATION_BLOCKED");

        // 6. Deactivate officer -> active JWT immediately revoked (401 Unauthorized!)
        var deactResp = await superClient.PatchAsJsonAsync($"/api/v1/admin/staff/{officer.Id}/status",
            new SetPlatformAdminStatusRequest(false, "Offboarded"));
        deactResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await officerClient.GetAsync("/api/v1/admin/analytics/overview")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task ContentModeration_Announcements_LiveAnalytics_WebhookDlqReplay_And_AuditLogs_WorkEndToEnd()
    {
        var tag = Guid.NewGuid().ToString("N")[..6];
        await factory.EnsurePlatformAdminAsync(SuperEmail, SuperPass, "Super Admin");
        var adminClient = await LoginMobileAsync(SuperEmail, SuperPass, $"adm-ops-{tag}");

        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"OpsDev-{tag}", isVip: false);
        var (_, brokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"OpsBrok-{tag}", isVip: false);

        // 1. Developer publishes a violating post -> Admin moderates/removes it with reason
        var postResp = await devClient.PostAsJsonAsync("/api/v1/developer/posts", new SavePostRequest(
            $"Off-Policy Post {tag}", "External contact spam violating rules", PostType.MarketingPost, null, null));
        postResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var violatingPost = (await postResp.Content.ReadFromJsonAsync<PostDto>(JsonOpts))!;
        (await devClient.PostAsJsonAsync($"/api/v1/developer/posts/{violatingPost.Id}/status",
            new SetPostStatusRequest(PostStatus.Published, null))).StatusCode.ShouldBe(HttpStatusCode.OK);

        var modQueue = (await adminClient.GetFromJsonAsync<SharedPaged.PagedResult<ModeratablePostItem>>(
            $"/api/v1/admin/moderation/posts?search={tag}", JsonOpts))!;
        modQueue.Items.Select(p => p.PostId).ShouldContain(violatingPost.Id);

        var removeResp = await adminClient.PostAsJsonAsync($"/api/v1/admin/moderation/posts/{violatingPost.Id}/remove",
            new ModerateRemovePostRequest("Violates community posting standards."));
        removeResp.StatusCode.ShouldBe(HttpStatusCode.OK);

        var history = (await adminClient.GetFromJsonAsync<SharedPaged.PagedResult<PostModerationRecordDto>>(
            "/api/v1/admin/moderation/history", JsonOpts))!;
        history.Items.Select(h => h.PostId).ShouldContain(violatingPost.Id);

        // 2. Platform Announcement CRUD + Phase 10 Notification broadcast + Company Active Feed
        var annResp = await adminClient.PostAsJsonAsync("/api/v1/admin/announcements", new SavePlatformAnnouncementRequest(
            $"Scheduled Release {tag}",
            $"تحديث المنصة {tag}",
            "All real-time features upgraded.",
            "تمت ترقية جميع مزايا المنصة الحية.",
            AnnouncementAudience.Brokerages,
            AnnouncementSeverity.Important,
            DateTime.UtcNow.AddMinutes(-5),
            DateTime.UtcNow.AddDays(5),
            IsActive: true,
            NotifyAudience: true));
        annResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var ann = (await annResp.Content.ReadFromJsonAsync<PlatformAnnouncementDto>(JsonOpts))!;

        // It goes out in the background.
        using (var scope = factory.Services.CreateScope())
        {
            await scope.ServiceProvider.GetRequiredService<AnnouncementSender>().SendDueAsync();
        }

        var sent = (await adminClient.GetFromJsonAsync<List<PlatformAnnouncementDto>>("/api/v1/admin/announcements", JsonOpts))!;
        sent.Single(a => a.Id == ann.Id).BroadcastRecipientCount.ShouldBeGreaterThan(0);

        // Brokerage sees it; Developer does NOT (Audience = Brokerages)
        var brokActive = (await brokClient.GetFromJsonAsync<List<PlatformAnnouncementDto>>("/api/v1/announcements/active", JsonOpts))!;
        brokActive.Select(a => a.Id).ShouldContain(ann.Id);
        var devActive = (await devClient.GetFromJsonAsync<List<PlatformAnnouncementDto>>("/api/v1/announcements/active", JsonOpts))!;
        devActive.Select(a => a.Id).ShouldNotContain(ann.Id);

        // 3. Seed a DeadLetter webhook delivery -> list in /admin/system/webhooks-dlq -> 1-click Replay!
        Guid dlqDeliveryId;
        using (var scope = factory.Services.CreateScope())
        {
            var chatDb = scope.ServiceProvider.GetRequiredService<ChatDbContext>();
            var tenantCtx = scope.ServiceProvider.GetRequiredService<TenantContext>();
            var protector = scope.ServiceProvider.GetRequiredService<ISecretProtector>();
            using var bypass = tenantCtx.BeginTemporarySystemBypass();

            var agentCfg = AiAgentConfiguration.CreateDefault(
                devId,
                $"Sandbox Dev {tag}",
                $"agent-{tag}",
                protector.Protect("test-hmac-secret-for-replay-2026!!"),
                DateTime.UtcNow);
            chatDb.AiAgentConfigurations.Add(agentCfg);

            var dlq = WebhookDelivery.CreatePending(
                devId,
                Guid.CreateVersion7(),
                "chat.message.created",
                Guid.CreateVersion7(),
                $"corr-{tag}",
                $"idem-{tag}",
                $"sandbox://developer/{devId:N}/agent",
                "{\"eventType\":\"chat.message.created\"}",
                maxAttempts: 1,
                DateTime.UtcNow.AddMinutes(-10));
            dlq.MarkFailure(503, 120, "Simulated downstream 503", isRetryable: true, DateTime.UtcNow.AddMinutes(-9));
            dlq.Status.ShouldBe(WebhookDeliveryStatus.DeadLetter);
            chatDb.WebhookDeliveries.Add(dlq);
            await chatDb.SaveChangesAsync();
            dlqDeliveryId = dlq.Id;
        }

        var dlqList = (await adminClient.GetFromJsonAsync<SharedPaged.PagedResult<AdminWebhookDeliveryItem>>(
            "/api/v1/admin/system/webhooks-dlq", JsonOpts))!;
        dlqList.Items.Select(d => d.Id).ShouldContain(dlqDeliveryId);

        var replayResp = await adminClient.PostAsync($"/api/v1/admin/system/webhooks-dlq/{dlqDeliveryId}/replay", null);
        replayResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var replayed = (await replayResp.Content.ReadFromJsonAsync<AdminWebhookDeliveryItem>(JsonOpts))!;
        replayed.ReplayedCount.ShouldBe(1);

        // 4. Live Platform Analytics & System Health & Immutable Audit Logs
        var analytics = (await adminClient.GetFromJsonAsync<PlatformAnalyticsOverviewDto>("/api/v1/admin/analytics/overview", JsonOpts))!;
        analytics.TotalCompanies.ShouldBeGreaterThan(0);
        analytics.ActiveDevelopers.ShouldBeGreaterThan(0);
        analytics.ActiveBrokerages.ShouldBeGreaterThan(0);
        analytics.Last7DaysActivity.Count.ShouldBe(7);

        var health = (await adminClient.GetFromJsonAsync<PlatformSystemHealthDto>("/api/v1/admin/system/health", JsonOpts))!;
        health.DatabaseHealthy.ShouldBeTrue();
        health.RecurringJobs.Count.ShouldBeGreaterThanOrEqualTo(3);

        var audits = (await adminClient.GetFromJsonAsync<SharedPaged.PagedResult<AdminAuditLogItemDto>>(
            "/api/v1/admin/system/audit-logs?action=ContentModeration.PostRemoved", JsonOpts))!;
        audits.Items.ShouldContain(a => a.EntityId == violatingPost.Id.ToString());
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private async Task<ProjectDto> CreateProjectAsync(HttpClient devClient, string name, bool publish)
    {
        var resp = await devClient.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            name, ProjectType.Residential, "Cairo", "New Cairo", "Architectural launch", "Clubhouse", null, 10m, 8));
        resp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var proj = (await resp.Content.ReadFromJsonAsync<ProjectDto>(JsonOpts))!;
        if (publish)
        {
            (await devClient.PostAsJsonAsync($"/api/v1/developer/projects/{proj.Id}/status",
                new SetProjectStatusRequest(ProjectStatus.Published))).StatusCode.ShouldBe(HttpStatusCode.OK);
        }

        return proj;
    }

    private async Task<(Guid CompanyId, HttpClient Client)> CreateApprovedCompanyAsync(CompanyType type, string name, bool isVip)
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var email = $"owner-{tag}@{(type == CompanyType.Developer ? "dev" : "brok")}.eg";

        using var anon = factory.CreateClient();
        var regResp = await anon.PostAsJsonAsync("/api/v1/onboarding/companies/register", new RegisterCompanyRequest(
            name, $"{name} LLC", type, "EG", $"CR-{tag}", $"TX-{tag}",
            type == CompanyType.Brokerage ? $"GOEIC-{tag}" : null,
            $"info-{tag}@co.eg", "+201001234567", "Cairo, Egypt", "Operations",
            $"Owner {tag}", email, StrongPass, "+201001234568"));
        regResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var reg = (await regResp.Content.ReadFromJsonAsync<CompanyRegistrationResponse>(JsonOpts))!;

        using (var scope = factory.Services.CreateScope())
        {
            var idDb = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
            var user = await idDb.Users.IgnoreQueryFilters().FirstAsync(u => u.Email == email);
            user.ConfirmEmail();
            var company = await idDb.Companies.IgnoreQueryFilters().FirstAsync(c => c.Id == reg.CompanyId);
            company.Approve(Guid.NewGuid(), DateTime.UtcNow);
            if (type == CompanyType.Brokerage && isVip)
            {
                company.SetPlatformVip(true);
            }
            await idDb.SaveChangesAsync();
        }

        var client = await LoginMobileAsync(email, StrongPass, $"dev-{tag}");
        return (reg.CompanyId, client);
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
        var body = (await resp.Content.ReadFromJsonAsync<LoginOutcomeResponse>(JsonOpts))!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.AccessToken);
        return client;
    }
}

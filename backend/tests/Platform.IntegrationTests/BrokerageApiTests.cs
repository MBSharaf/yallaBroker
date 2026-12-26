using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Brokerage.Application;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Marketplace.Application;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Teams.Application;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

public sealed class BrokerageApiTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string AdminEmail = "brk-admin@platform.eg";
    private const string AdminPass = "AdminStr0ng!2026";
    private const string StrongPass = "StrongP@ss!2026";

    [Fact]
    public async Task Overview_Workspace_Profile_And_IsPlatformVipMassAssignmentGuard_WorkEndToEnd()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);

        var (devId, devClient) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"BrkDev-{tag}", isVip: false);
        var (_, brokClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"BrkCo-{tag}", isVip: false);

        // Developer publishes a project
        var projResp = await devClient.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            $"Brk Horizon {tag}", ProjectType.Residential, "Cairo", "New Cairo", "Compound", null, null, 10m, 8));
        var proj = (await projResp.Content.ReadFromJsonAsync<ProjectDto>())!;
        (await devClient.PostAsJsonAsync($"/api/v1/developer/projects/{proj.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published)))
            .StatusCode.ShouldBe(HttpStatusCode.OK);

        // Developer cannot call brokerage workspace endpoints
        (await devClient.GetAsync("/api/v1/brokerage/overview")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // Brokerage owner follows developer & saves project (real operational activity!)
        (await brokClient.PostAsync($"/api/v1/marketplace/follows/{devId}", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await brokClient.PostAsJsonAsync("/api/v1/marketplace/saved", new SaveItemRequest(SavedTargetKind.Project, proj.Id)))
            .StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // 1. Overview KPIs reflect 100% live data
        var overview = await brokClient.GetFromJsonAsync<BrokerageOverviewDto>("/api/v1/brokerage/overview");
        overview.ShouldNotBeNull();
        overview.IsPlatformVip.ShouldBeFalse();
        overview.MyFollowedDevelopersCount.ShouldBe(1);
        overview.MySavedProjectsCount.ShouldBe(1);
        overview.TotalProjectsDiscovered.ShouldBeGreaterThanOrEqualTo(1);
        overview.MyLeadsCount.ShouldBe(0); // Zero mock data!
        overview.MyRecentActivity.ShouldContain(a => a.ActivityType == "DEVELOPER_FOLLOWED");
        overview.MyRecentActivity.ShouldContain(a => a.ActivityType == "ITEM_SAVED");

        // 2. Personal Workspace returns saved projects & activity timeline
        var workspace = await brokClient.GetFromJsonAsync<BrokerPersonalWorkspaceDto>("/api/v1/brokerage/workspace");
        workspace.ShouldNotBeNull();
        workspace.FollowedDevelopers.ShouldContain(d => d.DeveloperId == devId);
        workspace.SavedProjects.ShouldContain(p => p.Id == proj.Id);
        workspace.MyActivity.Count.ShouldBeGreaterThanOrEqualTo(2);

        // 3. Brokerage Profile Update + Mass-Assignment Protection (isPlatformVip MUST remain false!)
        using var spoofContent = new StringContent(
            """{"about":"Trusted New Cairo brokerage","website":"https://nile.example.eg","phone":"+201001112233","email":"info@nile.example.eg","city":"New Cairo","specialization":"Luxury Residential","isPlatformVip":true}""",
            Encoding.UTF8,
            "application/json");
        var putResp = await brokClient.PutAsync("/api/v1/brokerage/profile", spoofContent);
        putResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var updatedProfile = (await putResp.Content.ReadFromJsonAsync<BrokerageProfileDto>())!;
        updatedProfile.About.ShouldBe("Trusted New Cairo brokerage");
        updatedProfile.City.ShouldBe("New Cairo");
        updatedProfile.Specialization.ShouldBe("Luxury Residential");
        updatedProfile.IsPlatformVip.ShouldBeFalse();
    }

    [Fact]
    public async Task TeamActivity_EnforcesStrictDataScope_Own_Team_Company_And_BlocksCrossTeamOrCrossTenantIdor()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);

        var (devId, _) = await CreateApprovedCompanyAsync(CompanyType.Developer, $"ScopeDev-{tag}", isVip: false);
        var (brokAId, ownerAClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"BrokA-{tag}", isVip: true);
        var (_, ownerBClient) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, $"BrokB-{tag}", isVip: false);

        // Create two TeamGroups inside Brokerage A: Team Alpha and Team Beta
        var alphaResp = await ownerAClient.PostAsJsonAsync("/api/v1/team/groups", new CreateTeamGroupRequest($"Alpha-{tag}", "East Cairo"));
        alphaResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var alphaTeam = (await alphaResp.Content.ReadFromJsonAsync<TeamGroupDto>())!;

        var betaResp = await ownerAClient.PostAsJsonAsync("/api/v1/team/groups", new CreateTeamGroupRequest($"Beta-{tag}", "West Cairo"));
        betaResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var betaTeam = (await betaResp.Content.ReadFromJsonAsync<TeamGroupDto>())!;

        // Create a Team Leader role with team.activity.view + marketplace.view + marketplace.follow.manage
        var leaderRoleResp = await ownerAClient.PostAsJsonAsync("/api/v1/team/roles", new CreateRoleRequest(
            $"LeaderRole-{tag}", "Team supervision",
            [PlatformPermissions.Marketplace.View, PlatformPermissions.Marketplace.FollowManage, PlatformPermissions.Team.ActivityView]));
        leaderRoleResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var leaderRole = (await leaderRoleResp.Content.ReadFromJsonAsync<RoleDetailDto>())!;

        // Create a regular Broker role WITHOUT team.activity.view
        var brokerRoleResp = await ownerAClient.PostAsJsonAsync("/api/v1/team/roles", new CreateRoleRequest(
            $"BrokerRole-{tag}", "Field broker",
            [PlatformPermissions.Marketplace.View, PlatformPermissions.Marketplace.FollowManage]));
        brokerRoleResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var brokerRole = (await brokerRoleResp.Content.ReadFromJsonAsync<RoleDetailDto>())!;

        var (leaderUserId, leaderClient) = await InviteAndJoinAsync(ownerAClient, $"leader.{tag}@broka.eg", "Leader Alpha", leaderRole.Id, alphaTeam.Id, DataScope.Team);
        var (alphaUserId, alphaClient) = await InviteAndJoinAsync(ownerAClient, $"alpha.{tag}@broka.eg", "Broker Alpha", brokerRole.Id, alphaTeam.Id, DataScope.Own);
        var (betaUserId, betaClient) = await InviteAndJoinAsync(ownerAClient, $"beta.{tag}@broka.eg", "Broker Beta", brokerRole.Id, betaTeam.Id, DataScope.Own);

        // Generate real operational activities across Alpha, Beta, and Brokerage B
        (await alphaClient.PostAsync($"/api/v1/marketplace/follows/{devId}", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await betaClient.PostAsync($"/api/v1/marketplace/follows/{devId}", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await ownerBClient.PostAsync($"/api/v1/marketplace/follows/{devId}", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // 1. Regular Broker (DataScope.Own, no team.activity.view): Overview TeamSummary is null; team-activity is 403!
        var alphaOverview = await alphaClient.GetFromJsonAsync<BrokerageOverviewDto>("/api/v1/brokerage/overview");
        alphaOverview!.TeamSummary.ShouldBeNull();
        (await alphaClient.GetAsync("/api/v1/brokerage/team-activity")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 2. Team Leader (DataScope.Team on Team Alpha): sees ONLY Leader + Alpha, NEVER Beta or Brokerage B!
        var leaderTeamSummary = await leaderClient.GetFromJsonAsync<BrokerageTeamSummaryDto>("/api/v1/brokerage/team-activity");
        leaderTeamSummary.ShouldNotBeNull();
        leaderTeamSummary.AppliedDataScope.ShouldBe(DataScope.Team);
        leaderTeamSummary.Members.Select(m => m.UserId).ShouldContain(leaderUserId);
        leaderTeamSummary.Members.Select(m => m.UserId).ShouldContain(alphaUserId);
        leaderTeamSummary.Members.Select(m => m.UserId).ShouldNotContain(betaUserId);
        leaderTeamSummary.RecentActivity.ShouldContain(a => a.UserId == alphaUserId);
        leaderTeamSummary.RecentActivity.ShouldNotContain(a => a.UserId == betaUserId);

        // Cross-team IDOR probe by Team Leader targeting Beta broker -> 403 Forbidden + Audit Log!
        (await leaderClient.GetAsync($"/api/v1/brokerage/team-activity?userId={betaUserId}")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 3. Company Owner (DataScope.Company): sees ALL Brokerage A members (Owner + Leader + Alpha + Beta), ZERO Brokerage B!
        var ownerSummary = await ownerAClient.GetFromJsonAsync<BrokerageTeamSummaryDto>("/api/v1/brokerage/team-activity");
        ownerSummary.ShouldNotBeNull();
        ownerSummary.AppliedDataScope.ShouldBe(DataScope.Company);
        ownerSummary.Members.Count.ShouldBe(4);
        ownerSummary.Members.Select(m => m.UserId).ShouldContain(alphaUserId);
        ownerSummary.Members.Select(m => m.UserId).ShouldContain(betaUserId);

        // Cross-tenant IDOR probe: Brokerage B owner CANNOT query Brokerage A's broker
        (await ownerBClient.GetAsync($"/api/v1/brokerage/team-activity?userId={alphaUserId}")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // Verify security audit log was recorded for blocked cross-team DataScope violation
        using var scope = factory.Services.CreateScope();
        var platformDb = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        (await platformDb.AuditLogs.AsNoTracking()
            .AnyAsync(a => a.TenantId == brokAId && a.Action == "SECURITY_DATA_SCOPE_VIOLATION_BLOCKED")).ShouldBeTrue();
    }

    private async Task<(Guid UserId, HttpClient Client)> InviteAndJoinAsync(
        HttpClient ownerClient,
        string email,
        string fullName,
        Guid roleId,
        Guid teamId,
        DataScope scope)
    {
        var invResp = await ownerClient.PostAsJsonAsync("/api/v1/team/invitations",
            new SendInvitationRequest(email, fullName, "Broker", roleId, teamId, scope));
        invResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        await factory.DeliverOutboxAsync();
        var rawToken = factory.Emails.TokenFor(email, "accept-invitation");

        var anon = factory.CreateClient();
        var acceptResp = await anon.PostAsJsonAsync("/api/v1/team/invitations/accept",
            new AcceptInvitationRequest(rawToken, StrongPass, fullName, "+201009998877"));
        acceptResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var accepted = (await acceptResp.Content.ReadFromJsonAsync<AcceptInvitationResponse>())!;

        var client = await LoginMobileAsync(email, StrongPass, $"mob-{Guid.NewGuid():N}"[..16]);
        return (accepted.UserId, client);
    }

    private async Task<(Guid CompanyId, HttpClient Client)> CreateApprovedCompanyAsync(CompanyType type, string name, bool isVip)
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var client = factory.CreateClient();
        var ownerEmail = $"owner.{tag}@brk.eg";
        var reg = new RegisterCompanyRequest(
            name, $"{name} SAE", type, "EG", $"CR-{tag}", $"TC-{tag}",
            type == CompanyType.Brokerage ? $"GOEIC-{tag}" : null,
            $"office.{tag}@brk.eg", "+201000000021", "New Cairo", "Lead",
            $"Owner {tag}", ownerEmail, StrongPass, "+201000000022");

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

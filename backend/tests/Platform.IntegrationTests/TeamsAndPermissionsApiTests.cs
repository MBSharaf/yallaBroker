using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Identity.Application;
using Platform.Modules.Teams.Application;
using Platform.Modules.Teams.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.IntegrationTests;

public sealed class TeamsAndPermissionsApiTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string StrongPass = "TeamStr0ng!Pass#2026";
    private const string AdminEmail = "superadmin.teams@platform.eg";
    private const string AdminPass = "AdminStr0ng!2026";

    [Fact]
    public async Task ApprovedDeveloperCompany_ShouldHave9StarterRoles_AndSupportTeamGroupsAndInvitationsLifecycle()
    {
        var (companyId, ownerClient, _) = await RegisterAndApproveCompanyAsync(CompanyType.Developer);

        // 1. All 9 Developer starter roles were automatically provisioned!
        var roles = await ownerClient.GetFromJsonAsync<List<RoleDetailDto>>("/api/v1/team/roles");
        roles.ShouldNotBeNull();
        roles.Count.ShouldBe(9);
        roles.ShouldContain(r => r.Name == "Company Owner" && r.IsOwnerRole);
        roles.ShouldContain(r => r.Name == "Finance / Commission Manager");
        var salesAgentRole = roles.Single(r => r.Name == "Sales Agent");

        // 2. Create a sub-team ("North Coast Sales")
        var teamResp = await ownerClient.PostAsJsonAsync("/api/v1/team/groups", new CreateTeamGroupRequest("North Coast Sales", "Coastal branch"));
        teamResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var teamGroup = await teamResp.Content.ReadFromJsonAsync<TeamGroupDto>();
        teamGroup.ShouldNotBeNull();

        // 3. Send invitation, resend, cancel -> cancelled token MUST be rejected!
        var cancelledEmail = $"cancelled.{Guid.NewGuid():N}@dev.eg";
        string cancelledToken;
        Guid cancelledInviteId;
        using (var scope = factory.Services.CreateScope())
        {
            var tenantCtx = scope.ServiceProvider.GetRequiredService<TenantContext>();
            var ownerInfo = await ownerClient.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me");
            tenantCtx.SetAuthenticatedContext(companyId, CompanyType.Developer, false, ownerInfo!.UserId, ActorType.CompanyEmployee);

            var svc = scope.ServiceProvider.GetRequiredService<ITeamManagementService>();
            var sent = await svc.SendInvitationAsync(new SendInvitationRequest(cancelledEmail, "Cancelled User", "Agent", salesAgentRole.Id, teamGroup.Id, DataScope.Own), "127.0.0.1");
            sent.IsSuccess.ShouldBeTrue();
            cancelledInviteId = sent.Value.Invitation.Id;

            var resent = await svc.ResendInvitationAsync(cancelledInviteId, "127.0.0.1");
            resent.IsSuccess.ShouldBeTrue();
            resent.Value.Invitation.ResentCount.ShouldBe(1);
            cancelledToken = resent.Value.RawToken;
        }

        // Cancel via HTTP endpoint
        (await ownerClient.DeleteAsync($"/api/v1/team/invitations/{cancelledInviteId}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Attempting to accept cancelled invitation MUST fail with 400!
        var anon = factory.CreateClient();
        var rejectCancel = await anon.PostAsJsonAsync("/api/v1/team/invitations/accept", new AcceptInvitationRequest(cancelledToken, StrongPass));
        rejectCancel.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await rejectCancel.Content.ReadAsStringAsync()).ShouldContain("INVITATION_CANCELLED");

        // 4. Send valid invitation and accept -> employee logs in & sees scoped permissions!
        var employeeEmail = $"agent.{Guid.NewGuid():N}@dev.eg";
        var rawToken = await InviteEmployeeDirectAsync(companyId, ownerClient, employeeEmail, "Karim Agent", "Sales Agent", salesAgentRole.Id, teamGroup.Id, DataScope.Own);

        var acceptResp = await anon.PostAsJsonAsync("/api/v1/team/invitations/accept", new AcceptInvitationRequest(rawToken, StrongPass, "Karim Sales", "+201099999999"));
        acceptResp.StatusCode.ShouldBe(HttpStatusCode.Created);

        var empClient = await MobileLoginAsync(employeeEmail, StrongPass, $"emp-dev-{Guid.NewGuid():N}");
        var myPerms = await empClient.GetFromJsonAsync<MyPermissionsResponse>("/api/v1/team/my-permissions");
        myPerms.ShouldNotBeNull();
        myPerms.EffectivePermissions.ShouldContain(P.Units.View);
        myPerms.EffectivePermissions.ShouldNotContain(P.Team.Invite);

        // Sales Agent attempting to send invitation MUST be rejected with 403 Forbidden by Backend PBAC!
        var forbiddenInvite = await empClient.PostAsJsonAsync("/api/v1/team/invitations", new SendInvitationRequest("x@dev.eg", "X", "Agent", salesAgentRole.Id));
        forbiddenInvite.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task PermissionBuilder_CustomRoleAndIndividualGrantDenyOverrides_ShouldApplyImmediately()
    {
        var (companyId, ownerClient, _) = await RegisterAndApproveCompanyAsync(CompanyType.Developer);

        // 1. Create custom role ("Pricing Analyst")
        var createRoleResp = await ownerClient.PostAsJsonAsync("/api/v1/team/roles", new CreateRoleRequest(
            "Pricing Analyst",
            "Custom role for unit pricing and team read-only visibility",
            [P.Team.View, P.Units.View, P.Units.PriceEdit]));
        createRoleResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var customRole = await createRoleResp.Content.ReadFromJsonAsync<RoleDetailDto>();
        customRole.ShouldNotBeNull();

        // 2. Invite & accept employee with custom role
        var empEmail = $"analyst.{Guid.NewGuid():N}@dev.eg";
        var token = await InviteEmployeeDirectAsync(companyId, ownerClient, empEmail, "Nour Analyst", "Pricing Analyst", customRole.Id, null, DataScope.Company);
        var accept = await (await factory.CreateClient().PostAsJsonAsync("/api/v1/team/invitations/accept", new AcceptInvitationRequest(token, StrongPass)))
            .Content.ReadFromJsonAsync<AcceptInvitationResponse>();

        var empClient = await MobileLoginAsync(empEmail, StrongPass, $"analyst-{Guid.NewGuid():N}");

        // Has team.view -> GET /api/v1/team/members succeeds!
        (await empClient.GetAsync("/api/v1/team/members")).StatusCode.ShouldBe(HttpStatusCode.OK);

        // 3. Owner applies overrides: DENY team.view (-) and GRANT reports.export (+)
        var overrideResp = await ownerClient.PutAsJsonAsync(
            $"/api/v1/team/members/{accept!.MembershipId}/permission-overrides",
            new SetPermissionOverridesRequest(
            [
                new PermissionOverrideInput(P.Team.View, IsGranted: false, "Restrict roster view"),
                new PermissionOverrideInput(P.Reports.Export, IsGranted: true, "Allow pricing export")
            ]));
        overrideResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var updatedDetail = await overrideResp.Content.ReadFromJsonAsync<MemberDetailDto>();
        updatedDetail.ShouldNotBeNull();
        updatedDetail.EffectivePermissions.ShouldNotContain(P.Team.View);
        updatedDetail.EffectivePermissions.ShouldContain(P.Reports.Export);

        // Immediately enforced on Employee's VERY NEXT request -> 403 Forbidden on /team/members!
        (await empClient.GetAsync("/api/v1/team/members")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Scenario9_DeactivateAndDeleteEmployee_ShouldImmediatelyKickMobileSessionAndPreserveAuditHistory()
    {
        var (companyId, ownerClient, _) = await RegisterAndApproveCompanyAsync(CompanyType.Brokerage);

        var roles = await ownerClient.GetFromJsonAsync<List<RoleDetailDto>>("/api/v1/team/roles");
        roles.ShouldNotBeNull();
        roles.Count.ShouldBe(7); // 7 Brokerage starter roles!
        var brokerRole = roles.Single(r => r.Name == "Broker");

        // Invite and onboard Field Broker
        var brokerEmail = $"broker.{Guid.NewGuid():N}@brok.eg";
        var token = await InviteEmployeeDirectAsync(companyId, ownerClient, brokerEmail, "Ahmed Field Broker", "Broker", brokerRole.Id, null, DataScope.Own);
        var accepted = await (await factory.CreateClient().PostAsJsonAsync("/api/v1/team/invitations/accept", new AcceptInvitationRequest(token, StrongPass)))
            .Content.ReadFromJsonAsync<AcceptInvitationResponse>();

        // Broker logs in on Mobile (iOS)
        var brokerMobile = await MobileLoginAsync(brokerEmail, StrongPass, $"ios-broker-{Guid.NewGuid():N}");
        (await brokerMobile.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.OK);

        // 1. Deactivate -> Broker's active Mobile session MUST immediately get 401!
        (await ownerClient.PostAsync($"/api/v1/team/members/{accepted!.MembershipId}/deactivate", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await brokerMobile.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // 2. Reactivate -> Broker can log in again!
        (await ownerClient.PostAsync($"/api/v1/team/members/{accepted.MembershipId}/reactivate", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        var brokerMobile2 = await MobileLoginAsync(brokerEmail, StrongPass, $"ios-broker2-{Guid.NewGuid():N}");
        (await brokerMobile2.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.OK);

        // 3. Delete Employee -> Active Mobile session MUST immediately get 401 AND Audit/Activity history MUST remain intact!
        (await ownerClient.DeleteAsync($"/api/v1/team/members/{accepted.MembershipId}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await brokerMobile2.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // Employee activity history and immutable AuditLogs are STILL preserved!
        var activity = await ownerClient.GetFromJsonAsync<List<EmployeeActivityDto>>($"/api/v1/team/members/{accepted.MembershipId}/activity");
        activity.ShouldNotBeNull();
        activity.ShouldContain(a => a.ActivityType == "EMPLOYEE_JOINED");
        activity.ShouldContain(a => a.ActivityType == "EMPLOYEE_DELETED");

        using var scope = factory.Services.CreateScope();
        var platformDb = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var auditCount = await platformDb.AuditLogs.CountAsync(a => a.TenantId == companyId && a.EntityId == accepted.MembershipId.ToString());
        auditCount.ShouldBeGreaterThanOrEqualTo(4); // ACCEPTED, DEACTIVATED, REACTIVATED, DELETED
    }

    [Fact]
    public async Task LastCompanyOwnerProtection_ShouldPreventOrphaningCompany()
    {
        var (_, ownerClient, ownerMembershipId) = await RegisterAndApproveCompanyAsync(CompanyType.Developer);

        var roles = await ownerClient.GetFromJsonAsync<List<RoleDetailDto>>("/api/v1/team/roles");
        var ownerRole = roles!.Single(r => r.IsOwnerRole);
        var salesRole = roles!.Single(r => r.Name == "Sales Agent");

        // Cannot deactivate sole Company Owner
        var deactResp = await ownerClient.PostAsync($"/api/v1/team/members/{ownerMembershipId}/deactivate", null);
        deactResp.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await deactResp.Content.ReadAsStringAsync()).ShouldContain("LAST_COMPANY_OWNER_PROTECTED");

        // Cannot delete sole Company Owner
        var delResp = await ownerClient.DeleteAsync($"/api/v1/team/members/{ownerMembershipId}");
        delResp.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await delResp.Content.ReadAsStringAsync()).ShouldContain("LAST_COMPANY_OWNER_PROTECTED");

        // Cannot demote sole Company Owner to Sales Agent
        var demoteResp = await ownerClient.PatchAsJsonAsync($"/api/v1/team/members/{ownerMembershipId}", new UpdateMemberRequest("Owner", null, "Owner", null, DataScope.Company, [salesRole.Id]));
        demoteResp.StatusCode.ShouldBe(HttpStatusCode.Conflict);

        // Cannot delete Company Owner role
        var delRoleResp = await ownerClient.DeleteAsync($"/api/v1/team/roles/{ownerRole.Id}");
        delRoleResp.StatusCode.ShouldBe(HttpStatusCode.Conflict);
    }

    private async Task<(Guid CompanyId, HttpClient OwnerClient, Guid OwnerMembershipId)> RegisterAndApproveCompanyAsync(CompanyType companyType)
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var anon = factory.CreateClient();
        var regReq = new RegisterCompanyRequest(
            $"TeamCo {tag}", $"TeamCo {tag} SAE", companyType, "EG",
            $"TCR-{tag}", $"TTC-{tag}", companyType == CompanyType.Brokerage ? $"TGOEIC-{tag}" : null,
            $"office.{tag}@team.eg", "+201000000010", "New Cairo", "Contact",
            $"Owner {tag}", $"owner.{tag}@team.eg", StrongPass, "+201000000011");

        var reg = await (await anon.PostAsJsonAsync("/api/v1/onboarding/companies/register", regReq))
            .Content.ReadFromJsonAsync<CompanyRegistrationResponse>();
        reg.ShouldNotBeNull();

        var ownerClient = await MobileLoginAsync(regReq.OwnerEmail, StrongPass, $"owner-{tag}");

        // Upload required docs
        var reqDocs = companyType == CompanyType.Brokerage
            ? new[] { "COMMERCIAL_REGISTER", "TAX_CARD", "GOEIC_REGISTRY_CERT", "AUTHORIZED_SIGNATORY_ID" }
            : new[] { "COMMERCIAL_REGISTER", "TAX_CARD", "AUTHORIZED_SIGNATORY_ID" };

        foreach (var docCode in reqDocs)
        {
            var ps = await (await ownerClient.PostAsJsonAsync($"/api/v1/onboarding/companies/{reg.CompanyId}/documents/presign", new PresignDocumentRequest(docCode, $"{docCode}.pdf", "application/pdf", 1024)))
                .Content.ReadFromJsonAsync<PresignDocumentResponse>();
            (await ownerClient.PostAsJsonAsync($"/api/v1/onboarding/companies/{reg.CompanyId}/documents", new AttachDocumentRequest(docCode, $"{docCode}.pdf", ps!.StorageKey, "application/pdf", 1024, null)))
                .StatusCode.ShouldBe(HttpStatusCode.Created);
        }

        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var adminClient = await MobileLoginAsync(AdminEmail, AdminPass, $"admin-{tag}");
        (await adminClient.PostAsync($"/api/v1/admin/companies/{reg.CompanyId}/approve", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        var members = await ownerClient.GetFromJsonAsync<List<MemberListItemDto>>("/api/v1/team/members");
        members.ShouldNotBeNull();
        return (reg.CompanyId, ownerClient, members.Single().MembershipId);
    }

    private async Task<string> InviteEmployeeDirectAsync(
        Guid companyId,
        HttpClient ownerClient,
        string email,
        string fullName,
        string jobTitle,
        Guid roleId,
        Guid? teamId,
        DataScope scope)
    {
        var ownerInfo = await ownerClient.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me");
        using var diScope = factory.Services.CreateScope();
        var tenantCtx = diScope.ServiceProvider.GetRequiredService<TenantContext>();
        tenantCtx.SetAuthenticatedContext(companyId, ownerInfo!.CompanyType, ownerInfo.IsPlatformVip, ownerInfo.UserId, ActorType.CompanyEmployee);

        var svc = diScope.ServiceProvider.GetRequiredService<ITeamManagementService>();
        var res = await svc.SendInvitationAsync(new SendInvitationRequest(email, fullName, jobTitle, roleId, teamId, scope), "127.0.0.1");
        res.IsSuccess.ShouldBeTrue(res.IsFailure ? res.Error.Message : string.Empty);
        return res.Value.RawToken;
    }

    private async Task<HttpClient> MobileLoginAsync(string email, string password, string deviceId)
    {
        var client = factory.CreateClient();
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login")
        {
            Content = JsonContent.Create(new LoginRequest(email, password, deviceId))
        };
        req.Headers.Add(PlatformHeaderNames.ClientPlatform, "ios");
        req.Headers.Add(PlatformHeaderNames.DeviceId, deviceId);

        var resp = await client.SendAsync(req);
        resp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await resp.Content.ReadFromJsonAsync<LoginOutcomeResponse>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body!.AccessToken);
        return client;
    }
}

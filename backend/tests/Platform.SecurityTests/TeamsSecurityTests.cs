using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Modules.Teams.Application;
using Platform.Modules.Teams.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;
using Shouldly;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.SecurityTests;

public sealed class TeamsSecurityTests(SecurityApiFactory factory)
    : IClassFixture<SecurityApiFactory>
{
    private const string StrongPass = "SecTeam!Pass#2026";
    private const string AdminEmail = "sec.superadmin@platform.eg";
    private const string AdminPass = "SecAdmin!Pass#2026";

    [Fact]
    public async Task AntiPrivilegeEscalation_EmployeeCannotGrantUnheldPermissionsToRoleSelfOrInvitee()
    {
        var (companyId, ownerClient) = await CreateApprovedCompanyAsync(CompanyType.Developer);

        // Owner creates a restricted "HR Coordinator" role that CAN manage team/roles,
        // but does NOT hold `commissions.plans.manage` or `units.price.edit`!
        var coordRole = await (await ownerClient.PostAsJsonAsync("/api/v1/team/roles", new CreateRoleRequest(
            "HR Coordinator",
            "Can manage team and roles within own permissions only",
            [P.Team.View, P.Team.Invite, P.Team.Edit, P.Roles.View, P.Roles.Create, P.Roles.Edit, P.Roles.AssignPermissions])))
            .Content.ReadFromJsonAsync<RoleDetailDto>();
        coordRole.ShouldNotBeNull();

        var allRoles = await ownerClient.GetFromJsonAsync<List<RoleDetailDto>>("/api/v1/team/roles");
        var financeRole = allRoles!.Single(r => r.Name == "Finance / Commission Manager");

        // Onboard the HR Coordinator
        var coordEmail = $"coord.{Guid.NewGuid():N}@dev.eg";
        var coordToken = await InviteDirectlyAsync(companyId, ownerClient, coordEmail, "Sara Coordinator", coordRole.Id);
        var coordAccepted = await (await factory.CreateClient().PostAsJsonAsync("/api/v1/team/invitations/accept", new AcceptInvitationRequest(coordToken, StrongPass)))
            .Content.ReadFromJsonAsync<AcceptInvitationResponse>();

        var coordClient = await MobileLoginAsync(coordEmail, StrongPass, $"coord-{Guid.NewGuid():N}");

        // Attack 1: Coordinator tries to create a role containing `commissions.plans.manage` -> 403!
        var attack1 = await coordClient.PostAsJsonAsync("/api/v1/team/roles", new CreateRoleRequest("Shadow Finance", "Hack", [P.Commissions.PlansManage]));
        attack1.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await attack1.Content.ReadAsStringAsync()).ShouldContain("PRIVILEGE_ESCALATION_BLOCKED");

        // Attack 2: Coordinator tries to grant `commissions.plans.manage` to self via permission overrides -> 403!
        var attack2 = await coordClient.PutAsJsonAsync(
            $"/api/v1/team/members/{coordAccepted!.MembershipId}/permission-overrides",
            new SetPermissionOverridesRequest([new PermissionOverrideInput(P.Commissions.PlansManage, true, "Self-escalation attempt")]));
        attack2.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await attack2.Content.ReadAsStringAsync()).ShouldContain("PRIVILEGE_ESCALATION_BLOCKED");

        // Attack 3: Coordinator tries to invite someone into `Finance / Commission Manager` role -> 403!
        var attack3 = await coordClient.PostAsJsonAsync("/api/v1/team/invitations", new SendInvitationRequest($"hack.{Guid.NewGuid():N}@dev.eg", "Hack", "Finance", financeRole.Id));
        attack3.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await attack3.Content.ReadAsStringAsync()).ShouldContain("PRIVILEGE_ESCALATION_BLOCKED");

        // Verify ALL 3 security violations were written to immutable AuditLogs!
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var logged = await db.AuditLogs.CountAsync(a => a.TenantId == companyId && a.Action == "SECURITY_PRIVILEGE_ESCALATION_BLOCKED");
        logged.ShouldBeGreaterThanOrEqualTo(3);
    }

    [Fact]
    public async Task CrossTenantTeamsIdor_CompanyBCannotReadModifyDeactivateDeleteOrInviteUsingCompanyAData()
    {
        var (_, ownerA) = await CreateApprovedCompanyAsync(CompanyType.Developer);
        var (_, ownerB) = await CreateApprovedCompanyAsync(CompanyType.Developer);

        var membersA = await ownerA.GetFromJsonAsync<List<MemberListItemDto>>("/api/v1/team/members");
        var rolesA = await ownerA.GetFromJsonAsync<List<RoleDetailDto>>("/api/v1/team/roles");
        var targetMemberA = membersA!.Single();
        var targetRoleA = rolesA!.First(r => !r.IsOwnerRole);

        // Company B attempts cross-tenant IDOR across all Team & Role endpoints -> MUST get 404 Not Found!
        (await ownerB.GetAsync($"/api/v1/team/members/{targetMemberA.MembershipId}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await ownerB.PostAsync($"/api/v1/team/members/{targetMemberA.MembershipId}/deactivate", null)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await ownerB.DeleteAsync($"/api/v1/team/members/{targetMemberA.MembershipId}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await ownerB.PutAsJsonAsync($"/api/v1/team/members/{targetMemberA.MembershipId}/permission-overrides", new SetPermissionOverridesRequest([]))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await ownerB.PutAsJsonAsync($"/api/v1/team/roles/{targetRoleA.Id}", new UpdateRoleRequest("Hijacked", "Desc", [P.Units.View]))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await ownerB.PostAsJsonAsync("/api/v1/team/invitations", new SendInvitationRequest($"cross.{Guid.NewGuid():N}@b.eg", "X", "Agent", targetRoleA.Id))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task PlatformAdmin_CommercialNeutralityGuard_ShouldDenyAllCompanyCommercialPermissions()
    {
        using var scope = factory.Services.CreateScope();
        var evaluator = scope.ServiceProvider.GetRequiredService<IPermissionEvaluator>();
        var adminId = Guid.CreateVersion7();

        (await evaluator.HasPermissionAsync(adminId, null, ActorType.PlatformAdmin, CompanyType.Platform, P.PlatformAdmin.CompaniesApprove)).ShouldBeTrue();
        (await evaluator.HasPermissionAsync(adminId, null, ActorType.PlatformAdmin, CompanyType.Platform, P.Leads.Approve)).ShouldBeFalse();
        (await evaluator.HasPermissionAsync(adminId, null, ActorType.PlatformAdmin, CompanyType.Platform, P.Deals.StatusManage)).ShouldBeFalse();
        (await evaluator.HasPermissionAsync(adminId, null, ActorType.PlatformAdmin, CompanyType.Platform, P.Commissions.PlansManage)).ShouldBeFalse();
        (await evaluator.HasPermissionAsync(adminId, null, ActorType.PlatformAdmin, CompanyType.Platform, P.Units.PriceEdit)).ShouldBeFalse();
        (await evaluator.HasPermissionAsync(adminId, null, ActorType.PlatformAdmin, CompanyType.Platform, P.Visibility.VipPartnersManage)).ShouldBeFalse();
    }

    private async Task<(Guid CompanyId, HttpClient OwnerClient)> CreateApprovedCompanyAsync(CompanyType type)
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var anon = factory.CreateClient();
        var regReq = new RegisterCompanyRequest(
            $"SecTeam {tag}", $"SecTeam {tag} LLC", type, "EG", $"STCR-{tag}", $"STTC-{tag}", null,
            $"office.{tag}@secteam.eg", "+201200000001", "Cairo", "Admin", $"Owner {tag}", $"owner.{tag}@secteam.eg", StrongPass, null);

        var reg = await (await anon.PostAsJsonAsync("/api/v1/onboarding/companies/register", regReq))
            .Content.ReadFromJsonAsync<CompanyRegistrationResponse>();
        var ownerClient = await MobileLoginAsync(regReq.OwnerEmail, StrongPass, $"sec-owner-{tag}");

        var docs = type == CompanyType.Brokerage
            ? new[] { "COMMERCIAL_REGISTER", "TAX_CARD", "GOEIC_REGISTRY_CERT", "AUTHORIZED_SIGNATORY_ID" }
            : new[] { "COMMERCIAL_REGISTER", "TAX_CARD", "AUTHORIZED_SIGNATORY_ID" };

        foreach (var d in docs)
        {
            var ps = await (await ownerClient.PostAsJsonAsync($"/api/v1/onboarding/companies/{reg!.CompanyId}/documents/presign", new PresignDocumentRequest(d, $"{d}.pdf", "application/pdf", 1000)))
                .Content.ReadFromJsonAsync<PresignDocumentResponse>();
            (await ownerClient.PostAsJsonAsync($"/api/v1/onboarding/companies/{reg.CompanyId}/documents", new AttachDocumentRequest(d, $"{d}.pdf", ps!.StorageKey, "application/pdf", 1000, null)))
                .StatusCode.ShouldBe(HttpStatusCode.Created);
        }

        await EnsureAdminExistsAsync();
        var adminClient = await MobileLoginAsync(AdminEmail, AdminPass, $"sec-admin-{tag}");
        (await adminClient.PostAsync($"/api/v1/admin/companies/{reg!.CompanyId}/approve", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        return (reg.CompanyId, ownerClient);
    }

    private async Task EnsureAdminExistsAsync()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHashingService>();
        var norm = AdminEmail.ToUpperInvariant();
        if (!await db.Users.AnyAsync(u => u.NormalizedEmail == norm))
        {
            db.Users.Add(User.CreatePlatformAdmin(AdminEmail, "Sec Admin", "SuperAdmin", hasher.HashPassword(AdminPass), true));
            await db.SaveChangesAsync();
        }
    }

    private async Task<string> InviteDirectlyAsync(Guid companyId, HttpClient ownerClient, string email, string fullName, Guid roleId)
    {
        var me = await ownerClient.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me");
        using var scope = factory.Services.CreateScope();
        var ctx = scope.ServiceProvider.GetRequiredService<TenantContext>();
        ctx.SetAuthenticatedContext(companyId, me!.CompanyType, me.IsPlatformVip, me.UserId, ActorType.CompanyEmployee);
        var svc = scope.ServiceProvider.GetRequiredService<ITeamManagementService>();
        var res = await svc.SendInvitationAsync(new SendInvitationRequest(email, fullName, "Coordinator", roleId, null, DataScope.Company), "127.0.0.1");
        res.IsSuccess.ShouldBeTrue();
        return res.Value.RawToken;
    }

    private async Task<HttpClient> MobileLoginAsync(string email, string password, string deviceId)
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
        var body = await resp.Content.ReadFromJsonAsync<LoginOutcomeResponse>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body!.AccessToken);
        return client;
    }
}

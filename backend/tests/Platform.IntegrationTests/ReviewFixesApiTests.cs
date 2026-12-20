using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Teams.Application;
using Platform.Modules.Teams.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.IntegrationTests;

/// <summary>Regression tests for the Phase 5-7 review: email delivery, uploads, admin roles, lockout, escalation.</summary>
public sealed class ReviewFixesApiTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string Password = "StrongP@ss!2026";

    [Fact]
    public async Task RegistrationEmail_ShouldCarryAWorkingConfirmationLink_AndBeSentOnce()
    {
        var (_, email, _) = await RegisterAsync(CompanyType.Developer);
        await factory.DeliverOutboxAsync();
        await factory.DeliverOutboxAsync();
        factory.Emails.SentTo(email).Count.ShouldBe(1);

        var anonymous = factory.CreateClient();
        var token = factory.Emails.TokenFor(email, "verify-email");
        (await anonymous.PostAsJsonAsync("/api/v1/auth/email/verify", new VerifyEmailRequest(token))).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        var owner = await LoginAsync(email);
        (await owner.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!.EmailConfirmed.ShouldBeTrue();
        (await owner.PostAsync("/api/v1/auth/email/resend", null)).StatusCode.ShouldBe(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task OutboxRow_ShouldNeverHoldAUsableToken()
    {
        var (_, email, _) = await RegisterAsync(CompanyType.Developer);
        await factory.DeliverOutboxAsync();
        var token = factory.Emails.TokenFor(email, "verify-email");

        using var scope = factory.Services.CreateScope();
        var payloads = await scope.ServiceProvider.GetRequiredService<IdentityDbContext>().OutboxMessages
            .Where(m => m.EventType == "identity.auth.email_verification_requested")
            .Select(m => m.PayloadJson)
            .ToListAsync();
        payloads.ShouldNotBeEmpty();
        payloads.ShouldAllBe(p => !p.Contains(token));
    }

    [Fact]
    public async Task ForgotPassword_ShouldEmailALinkThatSetsANewPassword()
    {
        var (_, email, _) = await RegisterAsync(CompanyType.Developer);
        var anonymous = factory.CreateClient();
        (await anonymous.PostAsJsonAsync("/api/v1/auth/password/forgot", new ForgotPasswordRequest(email))).StatusCode.ShouldBe(HttpStatusCode.Accepted);
        (await anonymous.PostAsJsonAsync("/api/v1/auth/password/forgot", new { })).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        await factory.DeliverOutboxAsync();

        const string newPassword = "An0ther!Pass#2027";
        var token = factory.Emails.TokenFor(email, "reset-password");
        (await anonymous.PostAsJsonAsync("/api/v1/auth/password/reset", new ResetPasswordRequest(token, newPassword))).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        await LoginAsync(email, newPassword);
    }

    [Fact]
    public async Task InvitedEmployee_ShouldJoinThroughTheEmailedLink()
    {
        var (companyId, _, owner) = await CreateApprovedCompanyAsync();
        var email = NewEmail();
        var role = await RoleAsync(owner, "Sales Agent");
        (await owner.PostAsJsonAsync("/api/v1/team/invitations", new SendInvitationRequest(email, "Karim Adel", "Agent", role.Id))).StatusCode.ShouldBe(HttpStatusCode.Created);
        await factory.DeliverOutboxAsync();

        var token = factory.Emails.TokenFor(email, "accept-invitation");
        (await factory.CreateClient().PostAsJsonAsync("/api/v1/team/invitations/accept", new AcceptInvitationRequest(token, Password))).StatusCode.ShouldBe(HttpStatusCode.Created);
        var employee = await LoginAsync(email);
        (await employee.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!.CompanyId.ShouldBe(companyId);
    }

    [Fact]
    public async Task AttachingADocument_ShouldRequireARealUploadOfTheRightType()
    {
        var (companyId, _, owner) = await RegisterAsync(CompanyType.Developer);

        var presign = await owner.PostAsJsonAsync(
            $"/api/v1/onboarding/companies/{companyId}/documents/presign",
            new PresignDocumentRequest("TAX_CARD", "tax.pdf", "application/pdf", 100));
        var neverUploaded = (await presign.Content.ReadFromJsonAsync<PresignDocumentResponse>())!;
        (await ErrorCodeAsync(await owner.AttachAsync(companyId, neverUploaded))).ShouldBe("FILE_NOT_UPLOADED");

        var disguised = await owner.PresignAndUploadAsync(companyId, "TAX_CARD", "MZ this is a program"u8.ToArray());
        (await ErrorCodeAsync(await owner.AttachAsync(companyId, disguised))).ShouldBe("FILE_CONTENT_MISMATCH");

        var real = await owner.PresignAndUploadAsync(companyId, "TAX_CARD");
        (await owner.AttachAsync(companyId, real)).StatusCode.ShouldBe(HttpStatusCode.Created);

        using var body = new ByteArrayContent(DocumentUploads.Pdf);
        (await owner.PutAsync(real.UploadUrl.Replace("sig=", "sig=0"), body)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Admin_ShouldDownloadExactlyWhatWasUploaded()
    {
        var (companyId, _, owner) = await RegisterAsync(CompanyType.Developer);
        await owner.AttachAsync(companyId, await owner.PresignAndUploadAsync(companyId, "TAX_CARD"));

        var admin = await AdminAsync("Company Verification Admin");
        var detail = await admin.GetFromJsonAsync<AdminCompanyDetailDto>($"/api/v1/admin/companies/{companyId}");
        var download = await factory.CreateClient().GetAsync(detail!.Documents.Single().SignedDownloadUrl);

        download.Content.Headers.ContentType!.MediaType.ShouldBe("application/pdf");
        (await download.Content.ReadAsByteArrayAsync()).ShouldBe(DocumentUploads.Pdf);
    }

    [Fact]
    public async Task AdminRoles_ShouldLimitWhatEachAdministratorCanDo()
    {
        var (companyId, _, _) = await RegisterAsync(CompanyType.Brokerage);
        var support = await AdminAsync("Support Admin");
        var verifier = await AdminAsync("Company Verification Admin");

        (await support.GetAsync("/api/v1/admin/companies")).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await support.PostAsync($"/api/v1/admin/companies/{companyId}/approve", null)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await support.GetAsync($"/api/v1/admin/companies/{companyId}")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        (await verifier.PostAsync($"/api/v1/admin/companies/{companyId}/under-review", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await verifier.PatchAsJsonAsync($"/api/v1/admin/companies/{companyId}/platform-vip", new SetPlatformVipRequest(true))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        var unknown = await AdminAsync("Made Up Role");
        (await unknown.GetAsync("/api/v1/admin/companies")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task WrongMfaCodes_ShouldLockTheAccount()
    {
        var (_, email, owner) = await RegisterAsync(CompanyType.Developer);
        var setup = (await (await owner.PostAsync("/api/v1/auth/mfa/setup", null)).Content.ReadFromJsonAsync<MfaSetupResponse>())!;
        var totp = factory.Services.GetRequiredService<Platform.Modules.Identity.Security.ITotpMfaService>();
        (await owner.PostAsJsonAsync("/api/v1/auth/mfa/verify", new MfaVerifyRequest(totp.ComputeCode(setup.ManualEntryKey, DateTime.UtcNow)))).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        var anonymous = factory.CreateClient();
        var login = await anonymous.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, Password));
        var challenge = (await login.Content.ReadFromJsonAsync<LoginOutcomeResponse>())!.MfaChallengeToken!;
        for (var attempt = 1; attempt <= 5; attempt++)
        {
            var wrong = await anonymous.PostAsJsonAsync("/api/v1/auth/mfa/challenge", new MfaChallengeRequest(challenge, "000000"));
            (await ErrorCodeAsync(wrong)).ShouldBe(attempt < 5 ? "MFA_INVALID_CODE" : "ACCOUNT_LOCKED");
        }

        var rightCode = totp.ComputeCode(setup.ManualEntryKey, DateTime.UtcNow);
        (await ErrorCodeAsync(await anonymous.PostAsJsonAsync("/api/v1/auth/mfa/challenge", new MfaChallengeRequest(challenge, rightCode)))).ShouldBe("ACCOUNT_LOCKED");
    }

    [Fact]
    public async Task Employee_ShouldNotLiftTheirOwnDenyOrWidenTheirOwnScope()
    {
        var (_, _, owner) = await CreateApprovedCompanyAsync();
        var created = await owner.PostAsJsonAsync("/api/v1/team/roles", new CreateRoleRequest(
            "Team Coordinator", "Manages people", [P.Team.View, P.Team.Edit, P.Roles.View, P.Roles.Edit, P.Roles.AssignPermissions, P.Units.View]));
        var role = (await created.Content.ReadFromJsonAsync<RoleDetailDto>())!;

        var email = NewEmail();
        await owner.PostAsJsonAsync("/api/v1/team/invitations", new SendInvitationRequest(email, "Mona", "Coordinator", role.Id));
        await factory.DeliverOutboxAsync();
        var accepted = await factory.CreateClient().PostAsJsonAsync("/api/v1/team/invitations/accept", new AcceptInvitationRequest(factory.Emails.TokenFor(email, "accept-invitation"), Password));
        var membershipId = (await accepted.Content.ReadFromJsonAsync<AcceptInvitationResponse>())!.MembershipId;
        (await owner.PutAsJsonAsync($"/api/v1/team/members/{membershipId}/permission-overrides", new SetPermissionOverridesRequest([new(P.Units.View, false, "Restricted")]))).StatusCode.ShouldBe(HttpStatusCode.OK);

        var employee = await LoginAsync(email);
        var lift = await employee.PutAsJsonAsync($"/api/v1/team/members/{membershipId}/permission-overrides", new SetPermissionOverridesRequest([]));
        (await ErrorCodeAsync(lift)).ShouldBe("PRIVILEGE_ESCALATION_BLOCKED");

        var widen = await employee.PatchAsJsonAsync($"/api/v1/team/members/{membershipId}", new UpdateMemberRequest("Mona", null, "Coordinator", null, DataScope.Company));
        (await ErrorCodeAsync(widen)).ShouldBe("PRIVILEGE_ESCALATION_BLOCKED");

        var admins = await RoleAsync(owner, "Company Admin");
        var strip = await employee.PutAsJsonAsync($"/api/v1/team/roles/{admins.Id}", new UpdateRoleRequest("Company Admin", "Weakened", [P.Team.View]));
        (await ErrorCodeAsync(strip)).ShouldBe("ROLE_ABOVE_YOUR_PERMISSIONS");

        (await owner.PutAsJsonAsync($"/api/v1/team/members/{membershipId}/permission-overrides", new SetPermissionOverridesRequest([]))).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task RenamingATeamToATakenName_ShouldConflictInsteadOfFailing()
    {
        var (_, _, owner) = await CreateApprovedCompanyAsync();
        await owner.PostAsJsonAsync("/api/v1/team/groups", new CreateTeamGroupRequest("North"));
        var south = (await (await owner.PostAsJsonAsync("/api/v1/team/groups", new CreateTeamGroupRequest("South"))).Content.ReadFromJsonAsync<TeamGroupDto>())!;

        (await ErrorCodeAsync(await owner.PutAsJsonAsync($"/api/v1/team/groups/{south.Id}", new UpdateTeamGroupRequest("North")))).ShouldBe("DUPLICATE_TEAM_NAME");
        (await ErrorCodeAsync(await owner.PostAsJsonAsync("/api/v1/team/groups", new CreateTeamGroupRequest("East", null, Guid.NewGuid())))).ShouldBe("MEMBER_NOT_FOUND");
    }

    [Fact]
    public async Task ResubmittingWithATakenRegisterNumber_ShouldConflictInsteadOfFailing()
    {
        var (firstId, _, _) = await RegisterAsync(CompanyType.Developer);
        var (secondId, _, owner) = await RegisterAsync(CompanyType.Developer);
        var admin = await AdminAsync("Super Admin");
        await admin.PostAsJsonAsync($"/api/v1/admin/companies/{secondId}/reject", new RejectCompanyRequest("Wrong register number"));
        var taken = (await admin.GetFromJsonAsync<AdminCompanyDetailDto>($"/api/v1/admin/companies/{firstId}"))!.CommercialRegisterNo;

        var resubmit = await owner.PutAsJsonAsync("/api/v1/onboarding/companies/me/resubmit", new ResubmitCompanyRequest("B", "B", taken, "T", null, "0100", "Cairo", "Owner", null));
        (await ErrorCodeAsync(resubmit)).ShouldBe("DUPLICATE_COMMERCIAL_REGISTER");
    }

    [Fact]
    public async Task FrameworkErrors_ShouldUseTheSameProblemFormat()
    {
        (await ErrorCodeAsync(await factory.CreateClient().GetAsync("/api/v1/auth/me"))).ShouldBe("UNAUTHENTICATED");
        var (_, _, pendingOwner) = await RegisterAsync(CompanyType.Developer);
        (await ErrorCodeAsync(await pendingOwner.GetAsync("/api/v1/team/members"))).ShouldBe("ACCESS_FORBIDDEN");
    }

    [Fact]
    public async Task Timestamps_ShouldBeMarkedAsUtc()
    {
        var (_, _, owner) = await RegisterAsync(CompanyType.Developer);
        var sessions = await owner.GetFromJsonAsync<JsonElement>("/api/v1/auth/sessions");
        sessions[0].GetProperty("lastSeenAtUtc").GetString()!.ShouldEndWith("Z");
    }

    [Fact]
    public async Task FirstPlatformAdmin_ShouldNeverBeCreatedTwice()
    {
        await AdminAsync("Super Admin");
        using var scope = factory.Services.CreateScope();
        var firstAdmin = scope.ServiceProvider.GetRequiredService<FirstPlatformAdmin>();
        (await firstAdmin.EnsureAsync("second@platform.eg", Password)).ShouldBeFalse();
    }

    private static string NewEmail() => $"user.{Guid.NewGuid():N}@example.com";

    private static async Task<string?> ErrorCodeAsync(HttpResponseMessage response)
        => (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("errorCode").GetString();

    private async Task<(Guid CompanyId, string OwnerEmail, HttpClient Owner)> RegisterAsync(CompanyType type)
    {
        var email = NewEmail();
        var response = await factory.CreateClient().PostAsJsonAsync("/api/v1/onboarding/companies/register", new RegisterCompanyRequest(
            "Review Co", "Review Co LLC", type, "EG", $"CR-{Guid.NewGuid():N}", "TC-1", null,
            "office@example.com", "+201000000000", "Cairo", "Owner", "Owner", email, Password, null));
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        var company = (await response.Content.ReadFromJsonAsync<CompanyRegistrationResponse>())!;
        return (company.CompanyId, email, await LoginAsync(email));
    }

    private async Task<(Guid CompanyId, string OwnerEmail, HttpClient Owner)> CreateApprovedCompanyAsync()
    {
        var company = await RegisterAsync(CompanyType.Developer);
        foreach (var code in new[] { "COMMERCIAL_REGISTER", "TAX_CARD", "AUTHORIZED_SIGNATORY_ID" })
        {
            await company.Owner.AttachAsync(company.CompanyId, await company.Owner.PresignAndUploadAsync(company.CompanyId, code));
        }

        var admin = await AdminAsync("Super Admin");
        (await admin.PostAsync($"/api/v1/admin/companies/{company.CompanyId}/approve", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        return company;
    }

    private static async Task<RoleDetailDto> RoleAsync(HttpClient owner, string name)
        => (await owner.GetFromJsonAsync<List<RoleDetailDto>>("/api/v1/team/roles"))!.Single(r => r.Name == name);

    private async Task<HttpClient> AdminAsync(string role)
    {
        var email = $"{role.Replace(" ", string.Empty)}@platform.eg";
        await factory.EnsurePlatformAdminAsync(email, Password, role);
        return await LoginAsync(email);
    }

    private async Task<HttpClient> LoginAsync(string email, string password = Password)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add(PlatformHeaderNames.ClientPlatform, "ios");
        client.DefaultRequestHeaders.Add(PlatformHeaderNames.DeviceId, Guid.NewGuid().ToString("N"));
        var response = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, password));
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var session = (await response.Content.ReadFromJsonAsync<LoginOutcomeResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);
        return client;
    }
}

public sealed class TightRateLimitFactory : FoundationWebApplicationFactory
{
    protected override int CredentialsPerMinute => 3;
}

public sealed class RateLimitApiTests(TightRateLimitFactory factory) : IClassFixture<TightRateLimitFactory>
{
    [Fact]
    public async Task CredentialEndpoints_ShouldLimitGuessing_WithoutBlockingOtherEndpoints()
    {
        var client = factory.CreateClient();
        var login = new LoginRequest("nobody@example.com", "Wrong!Pass123");
        for (var i = 0; i < 3; i++)
        {
            (await client.PostAsJsonAsync("/api/v1/auth/login", login)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        }

        var limited = await client.PostAsJsonAsync("/api/v1/auth/login", login);
        limited.StatusCode.ShouldBe(HttpStatusCode.TooManyRequests);
        limited.Headers.RetryAfter.ShouldNotBeNull();
        (await limited.Content.ReadAsStringAsync()).ShouldContain("RATE_LIMITED");
        (await client.GetAsync("/api/v1/onboarding/document-requirements?companyType=1")).StatusCode.ShouldBe(HttpStatusCode.OK);
    }
}

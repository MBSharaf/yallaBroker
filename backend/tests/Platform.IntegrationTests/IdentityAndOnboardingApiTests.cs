using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

public sealed class IdentityAndOnboardingApiTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string StrongPass = "StrongP@ss!2026";
    private const string AdminEmail = "superadmin@platform.eg";
    private const string AdminPass = "AdminStr0ng!2026";

    [Fact]
    public async Task DocumentRequirements_EgyptBrokerage_ShouldIncludeConfigurableGoeicCertificate()
    {
        var client = factory.CreateClient();
        var resp = await client.GetAsync("/api/v1/onboarding/document-requirements?country=EG&companyType=2");
        resp.StatusCode.ShouldBe(HttpStatusCode.OK);

        var reqs = await resp.Content.ReadFromJsonAsync<List<VerificationRequirementDto>>();
        reqs.ShouldNotBeNull();
        reqs.ShouldContain(r => r.DocumentCode == "COMMERCIAL_REGISTER" && r.IsRequired);
        reqs.ShouldContain(r => r.DocumentCode == "TAX_CARD" && r.IsRequired);
        reqs.ShouldContain(r => r.DocumentCode == "GOEIC_REGISTRY_CERT" && r.IsActive);
        reqs.ShouldContain(r => r.DocumentCode == "AUTHORIZED_SIGNATORY_ID" && r.IsRequired);
    }

    [Fact]
    public async Task RegisterCompany_IndividualOrPlatformType_ShouldBeRejectedPerBR01()
    {
        var client = factory.CreateClient();
        var req = CreateRegisterRequest(CompanyType.Platform, "solo-" + Guid.NewGuid().ToString("N")[..8]);

        var resp = await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", req);
        resp.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task FullCompanyOnboardingLifecycle_RejectResubmitDocsApproveAndWorkspaceUnlock_ShouldWork()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var client = factory.CreateClient();

        // 1. Register Brokerage Company (starts Pending)
        var regReq = CreateRegisterRequest(CompanyType.Brokerage, tag);
        var regResp = await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", regReq);
        regResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var registered = await regResp.Content.ReadFromJsonAsync<CompanyRegistrationResponse>();
        registered.ShouldNotBeNull();
        registered.Status.ShouldBe(CompanyStatus.Pending);

        // 2. Owner logs in via Mobile (JWT + Refresh)
        var ownerClient = await CreateAuthenticatedMobileClientAsync(regReq.OwnerEmail, StrongPass, $"android-{tag}");

        // While Pending, operational workspace MUST return 403 Forbidden!
        var pendingWorkspace = await ownerClient.GetAsync("/api/v1/workspace/access-check");
        pendingWorkspace.StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 3. Platform Admin logs in
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var adminClient = await CreateAuthenticatedMobileClientAsync(AdminEmail, AdminPass, $"admin-dev-{tag}");

        // Reject without reason MUST fail with 400
        var badReject = await adminClient.PostAsJsonAsync($"/api/v1/admin/companies/{registered.CompanyId}/reject", new RejectCompanyRequest("", true));
        badReject.StatusCode.ShouldBe(HttpStatusCode.BadRequest);

        // Move to UnderReview then Reject with reason + allowResubmission=true
        (await adminClient.PostAsync($"/api/v1/admin/companies/{registered.CompanyId}/under-review", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await adminClient.PostAsJsonAsync($"/api/v1/admin/companies/{registered.CompanyId}/reject", new RejectCompanyRequest("GOEIC certificate missing", true))).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Owner sees Rejected status and reason
        var statusResp = await ownerClient.GetFromJsonAsync<OnboardingStatusResponse>("/api/v1/onboarding/companies/me/status");
        statusResp.ShouldNotBeNull();
        statusResp.Status.ShouldBe(CompanyStatus.Rejected);
        statusResp.RejectionReason.ShouldBe("GOEIC certificate missing");
        statusResp.AllowResubmission.ShouldBeTrue();
        statusResp.MissingRequiredDocumentCodes.ShouldContain("GOEIC_REGISTRY_CERT");

        // Owner uploads all 4 required documents via tenant-scoped presigned URLs
        foreach (var docCode in new[] { "COMMERCIAL_REGISTER", "TAX_CARD", "GOEIC_REGISTRY_CERT", "AUTHORIZED_SIGNATORY_ID" })
        {
            var presignResp = await ownerClient.PostAsJsonAsync(
                $"/api/v1/onboarding/companies/{registered.CompanyId}/documents/presign",
                new PresignDocumentRequest(docCode, $"{docCode}.pdf", "application/pdf", 250_000));
            presignResp.StatusCode.ShouldBe(HttpStatusCode.OK);
            var presign = await presignResp.Content.ReadFromJsonAsync<PresignDocumentResponse>();
            presign.ShouldNotBeNull();
            presign.StorageKey.ShouldStartWith($"tenants/{registered.CompanyId:N}/verification/");

            var attachResp = await ownerClient.PostAsJsonAsync(
                $"/api/v1/onboarding/companies/{registered.CompanyId}/documents",
                new AttachDocumentRequest(docCode, $"{docCode}.pdf", presign.StorageKey, "application/pdf", 250_000, null));
            attachResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        }

        // Owner resubmits application -> Pending again
        var resubmitResp = await ownerClient.PutAsJsonAsync("/api/v1/onboarding/companies/me/resubmit", new ResubmitCompanyRequest(
            regReq.CompanyName, regReq.LegalName, regReq.CommercialRegisterNo, regReq.TaxCardNo, "GOEIC-2026-77",
            regReq.PhoneNumber, regReq.Address, regReq.ContactPersonName, null));
        resubmitResp.StatusCode.ShouldBe(HttpStatusCode.OK);

        // Admin inspects company detail & gets short-lived signed download URLs
        var detail = await adminClient.GetFromJsonAsync<AdminCompanyDetailDto>($"/api/v1/admin/companies/{registered.CompanyId}");
        detail.ShouldNotBeNull();
        detail.Documents.Count.ShouldBe(4);
        detail.Documents.ShouldAllBe(d => !string.IsNullOrWhiteSpace(d.SignedDownloadUrl) && d.SignedDownloadUrl!.Contains("sig="));
        detail.MissingRequiredDocumentCodes.ShouldBeEmpty();

        // Admin approves company AND toggles Platform VIP badge
        (await adminClient.PostAsync($"/api/v1/admin/companies/{registered.CompanyId}/approve", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await adminClient.PatchAsJsonAsync($"/api/v1/admin/companies/{registered.CompanyId}/platform-vip", new SetPlatformVipRequest(true))).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Owner's existing token IMMEDIATELY unlocks workspace with live IsPlatformVip=true!
        var unlockedResp = await ownerClient.GetAsync("/api/v1/workspace/access-check");
        unlockedResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await unlockedResp.Content.ReadAsStringAsync();
        body.ShouldContain("\"workspaceUnlocked\":true");
        body.ShouldContain("\"isPlatformVip\":true");
    }

    [Fact]
    public async Task WebDualAuth_HttpOnlyCookiesAndCsrfProtection_ShouldEnforceDoubleSubmitHeader()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var regReq = CreateRegisterRequest(CompanyType.Developer, tag);
        var client = factory.CreateClient(new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactoryClientOptions { HandleCookies = false });

        (await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", regReq)).StatusCode.ShouldBe(HttpStatusCode.Created);

        // Login with X-Client-Platform: web
        using var loginMsg = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login")
        {
            Content = JsonContent.Create(new LoginRequest(regReq.OwnerEmail, StrongPass, "Chrome Web"))
        };
        loginMsg.Headers.Add(PlatformHeaderNames.ClientPlatform, "web");
        var loginResp = await client.SendAsync(loginMsg);
        loginResp.StatusCode.ShouldBe(HttpStatusCode.OK);

        // Web JSON body MUST NOT expose raw JWT or Refresh tokens!
        var loginBody = await loginResp.Content.ReadFromJsonAsync<LoginOutcomeResponse>();
        loginBody.ShouldNotBeNull();
        loginBody.AccessToken.ShouldBeNull();
        loginBody.RefreshToken.ShouldBeNull();

        var setCookies = loginResp.Headers.GetValues("Set-Cookie").ToList();
        var authCookie = ExtractCookieValue(setCookies, PlatformCookieNames.AccessToken);
        var csrfCookie = ExtractCookieValue(setCookies, PlatformCookieNames.CsrfToken);
        authCookie.ShouldNotBeNullOrWhiteSpace();
        csrfCookie.ShouldNotBeNullOrWhiteSpace();
        setCookies.Single(c => c.StartsWith($"{PlatformCookieNames.AccessToken}=", StringComparison.Ordinal)).ShouldContain("httponly", Case.Insensitive);

        var cookieHeader = $"{PlatformCookieNames.AccessToken}={authCookie}; {PlatformCookieNames.CsrfToken}={csrfCookie}";

        // Safe GET works with Cookie alone
        using var meReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/auth/me");
        meReq.Headers.Add("Cookie", cookieHeader);
        (await client.SendAsync(meReq)).StatusCode.ShouldBe(HttpStatusCode.OK);

        // State-changing POST WITHOUT X-CSRF-TOKEN MUST return 403 CSRF_TOKEN_INVALID!
        using var badPost = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/mfa/setup");
        badPost.Headers.Add("Cookie", cookieHeader);
        var csrfFail = await client.SendAsync(badPost);
        csrfFail.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await csrfFail.Content.ReadAsStringAsync()).ShouldContain("CSRF_TOKEN_INVALID");

        // State-changing POST WITH matching X-CSRF-TOKEN succeeds!
        using var goodPost = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/mfa/setup");
        goodPost.Headers.Add("Cookie", cookieHeader);
        goodPost.Headers.Add(PlatformHeaderNames.CsrfToken, csrfCookie);
        (await client.SendAsync(goodPost)).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task AccountLockout_FiveFailedAttempts_ShouldLockSixthAttemptEvenWithCorrectPassword()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var regReq = CreateRegisterRequest(CompanyType.Developer, tag);
        var client = factory.CreateClient();
        (await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", regReq)).StatusCode.ShouldBe(HttpStatusCode.Created);

        for (var i = 0; i < 5; i++)
        {
            var fail = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(regReq.OwnerEmail, "WrongPassword!99"));
            fail.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        }

        // 6th attempt with the CORRECT password must still be blocked by Lockout!
        var lockedResp = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(regReq.OwnerEmail, StrongPass));
        lockedResp.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await lockedResp.Content.ReadAsStringAsync()).ShouldContain("ACCOUNT_LOCKED");
    }

    [Fact]
    public async Task MfaTotpEndToEnd_ShouldRequireChallengeAndRejectChallengeTokenAsBearer()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var regReq = CreateRegisterRequest(CompanyType.Developer, tag);
        var anon = factory.CreateClient();
        (await anon.PostAsJsonAsync("/api/v1/onboarding/companies/register", regReq)).StatusCode.ShouldBe(HttpStatusCode.Created);

        var mobile = await CreateAuthenticatedMobileClientAsync(regReq.OwnerEmail, StrongPass, $"ios-mfa-{tag}");

        // Setup MFA
        var setupResp = await mobile.PostAsync("/api/v1/auth/mfa/setup", null);
        setupResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var setup = await setupResp.Content.ReadFromJsonAsync<MfaSetupResponse>();
        setup.ShouldNotBeNull();

        using var scope = factory.Services.CreateScope();
        var totp = scope.ServiceProvider.GetRequiredService<ITotpMfaService>();
        var validCode = totp.ComputeCode(setup.ManualEntryKey, DateTime.UtcNow);

        // Verify and enable MFA
        (await mobile.PostAsJsonAsync("/api/v1/auth/mfa/verify", new MfaVerifyRequest(validCode))).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // New login without MFA code returns challenge (NO access token yet!)
        using var loginMsg = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login")
        {
            Content = JsonContent.Create(new LoginRequest(regReq.OwnerEmail, StrongPass, "iPhone 16"))
        };
        loginMsg.Headers.Add(PlatformHeaderNames.ClientPlatform, "ios");
        loginMsg.Headers.Add(PlatformHeaderNames.DeviceId, $"ios-mfa-2-{tag}");
        var challengeResp = await anon.SendAsync(loginMsg);
        challengeResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var challengeBody = await challengeResp.Content.ReadFromJsonAsync<LoginOutcomeResponse>();
        challengeBody.ShouldNotBeNull();
        challengeBody.RequiresMfa.ShouldBeTrue();
        challengeBody.AccessToken.ShouldBeNull();
        challengeBody.MfaChallengeToken.ShouldNotBeNullOrWhiteSpace();

        // Attempting to use the MFA Challenge Token as a Bearer access token MUST fail with 401!
        var fakeBearer = factory.CreateClient();
        fakeBearer.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", challengeBody.MfaChallengeToken);
        (await fakeBearer.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // Completing MFA challenge with valid TOTP grants full Mobile session
        var completeResp = await anon.PostAsJsonAsync("/api/v1/auth/mfa/challenge", new MfaChallengeRequest(challengeBody.MfaChallengeToken!, validCode, "iPhone 16"));
        completeResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var completed = await completeResp.Content.ReadFromJsonAsync<LoginOutcomeResponse>();
        completed.ShouldNotBeNull();
        completed.RequiresMfa.ShouldBeFalse();
        completed.AccessToken.ShouldNotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task RemoteSessionRevocation_AndCompanySuspension_ShouldImmediatelyRejectMobileAccessTokenWith401()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var regReq = CreateRegisterRequest(CompanyType.Developer, tag);
        var anon = factory.CreateClient();
        var regResp = await anon.PostAsJsonAsync("/api/v1/onboarding/companies/register", regReq);
        var company = await regResp.Content.ReadFromJsonAsync<CompanyRegistrationResponse>();
        company.ShouldNotBeNull();

        // Owner logs in on 2 devices: Phone + Laptop
        var phoneClient = await CreateAuthenticatedMobileClientAsync(regReq.OwnerEmail, StrongPass, $"phone-{tag}");
        var laptopClient = await CreateAuthenticatedMobileClientAsync(regReq.OwnerEmail, StrongPass, $"laptop-{tag}");

        var sessions = await laptopClient.GetFromJsonAsync<List<ActiveSessionDto>>("/api/v1/auth/sessions");
        sessions.ShouldNotBeNull();
        sessions.Count.ShouldBe(2);
        var phoneSession = sessions.Single(s => s.DeviceIdentifier == $"phone-{tag}");

        // Laptop remotely revokes Phone session -> Phone's very next request MUST get 401 immediately!
        (await laptopClient.DeleteAsync($"/api/v1/auth/sessions/{phoneSession.DeviceId}")).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        (await phoneClient.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await laptopClient.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.OK);

        // Now upload docs + Approve + Suspend company -> Laptop MUST immediately get 401 and relogin gets 403!
        foreach (var docCode in new[] { "COMMERCIAL_REGISTER", "TAX_CARD", "AUTHORIZED_SIGNATORY_ID" })
        {
            var ps = await (await laptopClient.PostAsJsonAsync($"/api/v1/onboarding/companies/{company.CompanyId}/documents/presign", new PresignDocumentRequest(docCode, $"{docCode}.pdf", "application/pdf", 1000))).Content.ReadFromJsonAsync<PresignDocumentResponse>();
            (await laptopClient.PostAsJsonAsync($"/api/v1/onboarding/companies/{company.CompanyId}/documents", new AttachDocumentRequest(docCode, $"{docCode}.pdf", ps!.StorageKey, "application/pdf", 1000, null))).StatusCode.ShouldBe(HttpStatusCode.Created);
        }

        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var adminClient = await CreateAuthenticatedMobileClientAsync(AdminEmail, AdminPass, $"admin-susp-{tag}");
        (await adminClient.PostAsync($"/api/v1/admin/companies/{company.CompanyId}/approve", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Suspend company
        (await adminClient.PostAsJsonAsync($"/api/v1/admin/companies/{company.CompanyId}/suspend", new SuspendCompanyRequest("Legal compliance hold"))).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Laptop's existing JWT is IMMEDIATELY invalidated (401)!
        (await laptopClient.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // Re-login while suspended returns 403 COMPANY_SUSPENDED!
        var suspendedLogin = await anon.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(regReq.OwnerEmail, StrongPass));
        suspendedLogin.StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // Admin reactivates -> login works again!
        (await adminClient.PostAsync($"/api/v1/admin/companies/{company.CompanyId}/reactivate", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        var reactivatedClient = await CreateAuthenticatedMobileClientAsync(regReq.OwnerEmail, StrongPass, $"laptop2-{tag}");
        (await reactivatedClient.GetAsync("/api/v1/workspace/access-check")).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task PasswordReset_ShouldInvalidateAllActiveSessionsAndAllowLoginWithNewPassword()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var regReq = CreateRegisterRequest(CompanyType.Developer, tag);
        var anon = factory.CreateClient();
        (await anon.PostAsJsonAsync("/api/v1/onboarding/companies/register", regReq)).StatusCode.ShouldBe(HttpStatusCode.Created);

        var activeClient = await CreateAuthenticatedMobileClientAsync(regReq.OwnerEmail, StrongPass, $"reset-dev-{tag}");
        (await activeClient.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.OK);

        string rawResetToken;
        using (var scope = factory.Services.CreateScope())
        {
            var authSvc = scope.ServiceProvider.GetRequiredService<IAuthService>();
            var forgot = await authSvc.ForgotPasswordAsync(regReq.OwnerEmail, "127.0.0.1");
            forgot.IsSuccess.ShouldBeTrue();
            rawResetToken = forgot.Value!;
        }

        const string newPass = "NewStr0ng!Pass#2027";
        (await anon.PostAsJsonAsync("/api/v1/auth/password/reset", new ResetPasswordRequest(rawResetToken, newPass))).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Previous session MUST be immediately invalidated!
        (await activeClient.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // Login with new password succeeds!
        var newClient = await CreateAuthenticatedMobileClientAsync(regReq.OwnerEmail, newPass, $"reset-dev-2-{tag}");
        (await newClient.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.OK);

        // Login activity log records history
        var activity = await newClient.GetFromJsonAsync<List<LoginActivityDto>>("/api/v1/auth/login-activity");
        activity.ShouldNotBeNull();
        activity.ShouldContain(a => a.Outcome == LoginOutcome.Success);
    }

    [Fact]
    public async Task AdminCanToggleGoeicToOptional_AndApproveEgyptianBrokerageWithoutGoeicUpload()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var anon = factory.CreateClient();
        var regReq = CreateRegisterRequest(CompanyType.Brokerage, tag);
        var registered = await (await anon.PostAsJsonAsync("/api/v1/onboarding/companies/register", regReq)).Content.ReadFromJsonAsync<CompanyRegistrationResponse>();
        registered.ShouldNotBeNull();

        var ownerClient = await CreateAuthenticatedMobileClientAsync(regReq.OwnerEmail, StrongPass, $"goeic-opt-{tag}");

        // Upload only 3 docs (omitting GOEIC_REGISTRY_CERT)
        foreach (var docCode in new[] { "COMMERCIAL_REGISTER", "TAX_CARD", "AUTHORIZED_SIGNATORY_ID" })
        {
            var ps = await (await ownerClient.PostAsJsonAsync($"/api/v1/onboarding/companies/{registered.CompanyId}/documents/presign", new PresignDocumentRequest(docCode, $"{docCode}.pdf", "application/pdf", 1024))).Content.ReadFromJsonAsync<PresignDocumentResponse>();
            (await ownerClient.PostAsJsonAsync($"/api/v1/onboarding/companies/{registered.CompanyId}/documents", new AttachDocumentRequest(docCode, $"{docCode}.pdf", ps!.StorageKey, "application/pdf", 1024, null))).StatusCode.ShouldBe(HttpStatusCode.Created);
        }

        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var adminClient = await CreateAuthenticatedMobileClientAsync(AdminEmail, AdminPass, $"admin-goeic-{tag}");

        // While GOEIC is required, approval MUST fail with 400 MISSING_REQUIRED_DOCUMENTS
        var blockedApprove = await adminClient.PostAsync($"/api/v1/admin/companies/{registered.CompanyId}/approve", null);
        blockedApprove.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await blockedApprove.Content.ReadAsStringAsync()).ShouldContain("GOEIC_REGISTRY_CERT");

        // Admin configures GOEIC_REGISTRY_CERT as Optional (IsRequired = false)
        var toggleResp = await adminClient.PutAsJsonAsync("/api/v1/admin/verification-requirements", new UpsertVerificationRequirementRequest(
            "EG", CompanyType.Brokerage, "GOEIC_REGISTRY_CERT",
            "شهادة القيد (GOEIC)", "GOEIC Certificate",
            "اختياري مؤقتاً", "Temporarily optional",
            IsRequired: false, IsActive: true, DisplayOrder: 3));
        toggleResp.StatusCode.ShouldBe(HttpStatusCode.OK);

        // Now approval succeeds cleanly!
        (await adminClient.PostAsync($"/api/v1/admin/companies/{registered.CompanyId}/approve", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);

        // Restore GOEIC back to required so sibling tests see clean defaults
        await adminClient.PutAsJsonAsync("/api/v1/admin/verification-requirements", new UpsertVerificationRequirementRequest(
            "EG", CompanyType.Brokerage, "GOEIC_REGISTRY_CERT",
            "شهادة القيد (GOEIC)", "GOEIC Certificate",
            "شهادة القيد بسجل الوسطاء العقاريين.", "GOEIC brokerage registry certificate.",
            IsRequired: true, IsActive: true, DisplayOrder: 3));
    }

    private async Task<HttpClient> CreateAuthenticatedMobileClientAsync(string email, string password, string deviceId)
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
        body.ShouldNotBeNull();
        body.AccessToken.ShouldNotBeNullOrWhiteSpace();

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.AccessToken);
        return client;
    }

    private static RegisterCompanyRequest CreateRegisterRequest(CompanyType type, string tag) => new(
        CompanyName: $"Co {tag}",
        LegalName: $"Co {tag} SAE",
        CompanyType: type,
        CountryCode: "EG",
        CommercialRegisterNo: $"CR-{tag}",
        TaxCardNo: $"TC-{tag}",
        GoeicRegistryNo: type == CompanyType.Brokerage ? $"GOEIC-{tag}" : null,
        OfficialEmail: $"office.{tag}@realestate.eg",
        PhoneNumber: "+201000000001",
        Address: "New Cairo, 5th Settlement, Egypt",
        ContactPersonName: "Ahmed Manager",
        OwnerFullName: $"Owner {tag}",
        OwnerEmail: $"owner.{tag}@realestate.eg",
        OwnerPassword: StrongPass,
        OwnerPhoneNumber: "+201000000002");

    private static string? ExtractCookieValue(IEnumerable<string> setCookieHeaders, string cookieName)
    {
        var prefix = cookieName + "=";
        var match = setCookieHeaders.FirstOrDefault(h => h.StartsWith(prefix, StringComparison.Ordinal));
        if (match is null)
        {
            return null;
        }

        var valuePart = match[prefix.Length..];
        var semicolonIndex = valuePart.IndexOf(';');
        return semicolonIndex >= 0 ? valuePart[..semicolonIndex] : valuePart;
    }
}

using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Security;
using Platform.Modules.Notifications.Application;
using Platform.Modules.PlatformAdmin.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.IntegrationTests;

public sealed class AdminMfaFactory : FoundationWebApplicationFactory
{
    protected override bool RequireAdminMfa => true;
}

/// <summary>An admin without two-step sign-in reaches nothing except the page that turns it on.</summary>
public sealed class AdminProtectionApiTests(AdminMfaFactory factory) : CompanyApiTests(factory), IClassFixture<AdminMfaFactory>
{
    private ITotpMfaService Codes => Factory.Services.GetRequiredService<ITotpMfaService>();

    private async Task<(HttpClient Client, string Secret)> SetUpMfaAsync(string role)
    {
        var admin = await AdminAsync(role);
        var setup = await ReadAsync<MfaSetupResponse>(await admin.PostAsync("/api/v1/auth/mfa/setup", null));
        var code = Codes.ComputeCode(setup.ManualEntryKey, DateTime.UtcNow);
        (await admin.PostAsJsonAsync("/api/v1/auth/mfa/verify", new MfaVerifyRequest(code))).IsSuccessStatusCode.ShouldBeTrue();
        return (admin, setup.ManualEntryKey);
    }

    private async Task<HttpClient> SignInWithCodeAsync(string role, string secret)
    {
        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Add(Platform.Shared.Security.PlatformHeaderNames.ClientPlatform, "ios");
        client.DefaultRequestHeaders.Add(Platform.Shared.Security.PlatformHeaderNames.DeviceId, Guid.NewGuid().ToString("N"));
        var session = await ReadAsync<LoginOutcomeResponse>(await client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest($"{role.Replace(" ", string.Empty)}@platform.eg", Password, MfaCode: Codes.ComputeCode(secret, DateTime.UtcNow))));
        client.DefaultRequestHeaders.Authorization = new("Bearer", session.AccessToken);
        return client;
    }

    [Fact]
    public async Task AdminWithoutTwoSteps_ShouldReachNothing_UntilTheyTurnItOn()
    {
        var admin = await AdminAsync("Super Admin");
        (await admin.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!.MustSetUpMfa.ShouldBeTrue();
        foreach (var path in new[] { "/admin/companies", "/admin/staff", "/admin/billing/summary", "/admin/communities", "/pricing/admin/plans" })
        {
            (await admin.GetAsync($"/api/v1{path}")).StatusCode.ShouldBe(HttpStatusCode.Forbidden, path);
        }

        var (_, secret) = await SetUpMfaAsync("Super Admin");
        var signedIn = await SignInWithCodeAsync("Super Admin", secret);
        (await signedIn.GetFromJsonAsync<CurrentUserDto>("/api/v1/auth/me"))!.MustSetUpMfa.ShouldBeFalse();
        (await signedIn.GetAsync("/api/v1/admin/companies")).StatusCode.ShouldBe(HttpStatusCode.OK);

        var stop = await signedIn.PostAsJsonAsync("/api/v1/auth/mfa/disable", new MfaDisableRequest(Password, Codes.ComputeCode(secret, DateTime.UtcNow)));
        (await ErrorCodeAsync(stop)).ShouldBe("MFA_REQUIRED_FOR_ADMINS");

        // A colleague who lost their phone gets a new start, but only from somebody with at least the same rights.
        var (supportClient, supportSecret) = await SetUpMfaAsync("Support Admin");
        var staff = (await signedIn.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<PlatformAdminStaffItem>>("/api/v1/admin/staff"))!.Items;
        var support = staff.Single(s => s.PlatformRole == "Support Admin");
        var super = staff.Single(s => s.PlatformRole == "Super Admin");
        (await signedIn.PostAsync($"/api/v1/admin/staff/{super.Id}/reset-mfa", null)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await ReadAsync<PlatformAdminStaffItem>(await signedIn.PostAsync($"/api/v1/admin/staff/{support.Id}/reset-mfa", null))).MfaEnabled.ShouldBeFalse();
        (await supportClient.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        supportSecret.ShouldNotBeEmpty();
    }
}

/// <summary>The platform team hears about work that waits for it.</summary>
public sealed class PlatformTeamAlertTests(FoundationWebApplicationFactory factory) : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    [Fact]
    public async Task NewCompanyAndNewTicket_ShouldAlertTheRightAdminsOnce()
    {
        var support = await AdminAsync("Support Admin");
        var verifier = await AdminAsync("Company Verification Admin");
        var (_, _, owner) = await CreateApprovedCompanyAsync(CompanyType.Brokerage, "Alert Brokers");
        await Factory.DeliverOutboxAsync();
        (await TitlesAsync(verifier)).Count(t => t == "شركة جديدة جاهزة للمراجعة").ShouldBe(1);
        (await TitlesAsync(support)).ShouldBeEmpty();

        (await owner.PostAsJsonAsync("/api/v1/support/tickets", new OpenSupportTicketRequest("Cannot see my plan", "billing", "The page is empty."))).StatusCode.ShouldBe(HttpStatusCode.Created);
        await Factory.DeliverOutboxAsync();
        (await TitlesAsync(support)).ShouldBe(["تذكرة دعم جديدة"]);
        (await TitlesAsync(verifier)).ShouldNotContain("تذكرة دعم جديدة");
    }

    private static async Task<IReadOnlyList<string>> TitlesAsync(HttpClient client)
        => (await client.GetFromJsonAsync<Platform.Shared.Primitives.PagedResult<NotificationDto>>("/api/v1/notifications"))!.Items.Select(n => n.TitleAr).ToList();
}

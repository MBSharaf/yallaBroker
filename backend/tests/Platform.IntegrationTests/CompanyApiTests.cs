using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Platform.Modules.Identity.Application;
using Platform.Modules.Teams.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>Registers companies, signs people in and reads error codes, for tests that work through the API.</summary>
public abstract class CompanyApiTests(FoundationWebApplicationFactory factory)
{
    protected const string Password = "StrongP@ss!2026";

    protected FoundationWebApplicationFactory Factory { get; } = factory;

    protected static string NewEmail() => $"user.{Guid.NewGuid():N}@example.com";

    protected static async Task<string?> ErrorCodeAsync(HttpResponseMessage response)
        => (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("errorCode").GetString();

    protected async Task<(Guid CompanyId, string OwnerEmail, HttpClient Owner)> RegisterAsync(CompanyType type, string? name = null)
    {
        var email = NewEmail();
        var response = await Factory.CreateClient().PostAsJsonAsync("/api/v1/onboarding/companies/register", new RegisterCompanyRequest(
            name ?? "Review Co", "Review Co LLC", type, "EG", $"CR-{Guid.NewGuid():N}", "TC-1", null,
            "office@example.com", "+201000000000", "Cairo", "Owner", "Owner", email, Password, null));
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        var company = (await response.Content.ReadFromJsonAsync<CompanyRegistrationResponse>())!;
        return (company.CompanyId, email, await LoginAsync(email));
    }

    protected async Task<(Guid CompanyId, string OwnerEmail, HttpClient Owner)> CreateApprovedCompanyAsync(CompanyType type = CompanyType.Developer, string? name = null)
    {
        var company = await RegisterAsync(type, name);
        string[] extra = type == CompanyType.Brokerage ? ["GOEIC_REGISTRY_CERT"] : [];
        foreach (var code in extra.Concat(["COMMERCIAL_REGISTER", "TAX_CARD", "AUTHORIZED_SIGNATORY_ID"]))
        {
            await company.Owner.AttachAsync(company.CompanyId, await company.Owner.PresignAndUploadAsync(company.CompanyId, code));
        }

        var admin = await AdminAsync("Super Admin");
        (await admin.PostAsync($"/api/v1/admin/companies/{company.CompanyId}/approve", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        return company;
    }

    protected static async Task<RoleDetailDto> RoleAsync(HttpClient owner, string name)
        => (await owner.GetFromJsonAsync<List<RoleDetailDto>>("/api/v1/team/roles"))!.Single(r => r.Name == name);

    protected async Task<HttpClient> AdminAsync(string role)
    {
        var email = $"{role.Replace(" ", string.Empty)}@platform.eg";
        await Factory.EnsurePlatformAdminAsync(email, Password, role);
        return await LoginAsync(email);
    }

    protected async Task<HttpClient> LoginAsync(string email, string password = Password)
    {
        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Add(PlatformHeaderNames.ClientPlatform, "ios");
        client.DefaultRequestHeaders.Add(PlatformHeaderNames.DeviceId, Guid.NewGuid().ToString("N"));
        var response = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, password));
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var session = (await response.Content.ReadFromJsonAsync<LoginOutcomeResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);
        return client;
    }
}

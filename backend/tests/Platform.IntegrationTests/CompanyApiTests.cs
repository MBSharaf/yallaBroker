using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Application.Import;
using Platform.Modules.Catalog.Domain;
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
        if (type == CompanyType.Developer)
        {
            await Factory.GrantPlanWithFeaturesAsync(company.CompanyId, type);
        }

        return company;
    }

    protected static async Task<RoleDetailDto> RoleAsync(HttpClient owner, string name)
        => (await owner.GetFromJsonAsync<List<RoleDetailDto>>("/api/v1/team/roles"))!.Single(r => r.Name == name);

    protected async Task<(Guid UserId, HttpClient Client)> AddEmployeeAsync(HttpClient owner, string roleName, string name)
    {
        var email = NewEmail();
        var role = await RoleAsync(owner, roleName);
        (await owner.PostAsJsonAsync("/api/v1/team/invitations", new SendInvitationRequest(email, name, "Sales", role.Id))).StatusCode.ShouldBe(HttpStatusCode.Created);
        await Factory.DeliverOutboxAsync();
        var token = Factory.Emails.TokenFor(email, "accept-invitation");
        var accepted = await Factory.CreateClient().PostAsJsonAsync("/api/v1/team/invitations/accept", new AcceptInvitationRequest(token, Password));
        accepted.StatusCode.ShouldBe(HttpStatusCode.Created);
        return ((await accepted.Content.ReadFromJsonAsync<AcceptInvitationResponse>())!.UserId, await LoginAsync(email));
    }

    protected static async Task<(ProjectDto Project, UnitDto Unit)> PublishProjectAsync(HttpClient developer, string name, string unitCode = "A-101")
    {
        var project = await ReadAsync<ProjectDto>(await developer.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            name, ProjectType.Residential, "Cairo", "New Cairo", "Compound", "Club", new DateOnly(2028, 12, 1), 10m, 8)));
        (await developer.PostAsJsonAsync($"/api/v1/developer/projects/{project.Id}/status", new SetProjectStatusRequest(ProjectStatus.Published))).EnsureSuccessStatusCode();
        var unit = await ReadAsync<UnitDto>(await developer.PostAsJsonAsync("/api/v1/developer/units", new CreateUnitRequest(
            project.Id, unitCode, UnitType.Apartment, 170m, 5_000_000m, Bedrooms: 3, Bathrooms: 2, Floor: "4", View: "Pool")));
        return (project, unit);
    }

    protected static async Task<ImportDto> UploadAsync(HttpClient developer, Guid projectId, string csv)
        => await ReadAsync<ImportDto>(await developer.PostAsync($"/api/v1/developer/projects/{projectId}/price-sheet-imports",
            new MultipartFormDataContent { { new ByteArrayContent(Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(csv)).ToArray()), "file", "units.csv" } }));

    protected static async Task<ImportDto> ConfirmAsync(HttpClient developer, Guid importId)
        => await ReadAsync<ImportDto>(await developer.PostAsJsonAsync($"/api/v1/developer/price-sheet-imports/{importId}/confirm", new ConfirmImportRequest()));

    protected static async Task<T> ReadAsync<T>(HttpResponseMessage response)
    {
        var body = await response.Content.ReadAsStringAsync();
        response.IsSuccessStatusCode.ShouldBeTrue(body);
        return JsonSerializer.Deserialize<T>(body, JsonSerializerOptions.Web)!;
    }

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

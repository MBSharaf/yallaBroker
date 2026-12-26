using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Teams.Application;
using Platform.Shared.Contracts;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>
/// Attacks every endpoint the API really maps, so a new one is covered without writing a new test:
/// first without a session, then as another company that knows the victim's ids (Scenario 10).
/// </summary>
public sealed partial class EndpointAttackSweepTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string StrongPass = "StrongP@ss!2026";
    private const string AdminEmail = "sweep-admin@platform.eg";
    private const string Tampered = "TAMPERED";

    /// <summary>Everything that answers without a session. Adding a line here is a security decision.</summary>
    private static readonly string[] PublicEndpoints =
    [
        "GET /api/v1/ai-gateway/live-inventory/search", // signed with HMAC
        "GET /api/v1/billing/pricing",
        "GET /api/v1/local-storage/{**key}", // signed URL, development only
        "GET /api/v1/onboarding/document-requirements",
        "GET /api/v1/pricing/plans",
        "GET /api/v1/public/projects/{id:guid}",
        "GET /api/v1/public/projects/{id:guid}/cover",
        "GET /api/v1/public/units/{id:guid}", // no code, commission or contacts
        "GET /api/v1/public/units/{id:guid}/cover",
        "GET /api/v1/system/info",
        "GET /docs/scalar.aspnetcore.js", // development only
        "GET /docs/scalar.js", // development only
        "GET /docs/{documentName?}", // development only
        "GET /health/live",
        "GET /health/ready",
        "GET /openapi/{documentName}.json", // development only
        "POST /api/v1/auth/email/verify",
        "POST /api/v1/auth/login",
        "POST /api/v1/auth/mfa/challenge",
        "POST /api/v1/auth/password/forgot",
        "POST /api/v1/auth/password/reset",
        "POST /api/v1/billing/paymob/webhook", // signed with HMAC
        "POST /api/v1/onboarding/companies/register",
        "POST /api/v1/team/invitations/accept", // needs the emailed token
        "POST /api/v1/public/contact",
        "PUT /api/v1/local-storage/{**key}", // signed URL, development only
    ];

    private sealed record Target(string Method, string Route);

    [Fact]
    public async Task EveryEndpoint_ShouldRequireASession_UnlessListedAsPublic()
    {
        using var client = factory.CreateClient();
        var open = new List<string>();
        foreach (var target in Targets())
        {
            using var response = await SendAsync(client, target, Guid.NewGuid());
            ((int)response.StatusCode).ShouldBeLessThan(500, $"{target.Method} {target.Route}");
            if (response.StatusCode != HttpStatusCode.Unauthorized)
            {
                open.Add($"{target.Method} {target.Route}");
            }
        }

        open.Order(StringComparer.Ordinal).ShouldBe(PublicEndpoints.Order(StringComparer.Ordinal));
    }

    [Theory]
    [InlineData(CompanyType.Developer)]
    [InlineData(CompanyType.Brokerage)]
    public async Task AnotherCompany_KnowingEveryId_ShouldReadAndChangeNothing(CompanyType attackerType)
    {
        var secret = $"SECRET{Guid.NewGuid():N}"[..18];
        using var victim = await CreateApprovedCompanyAsync(CompanyType.Developer, $"Victim {Guid.NewGuid():N}"[..20]);
        await FillPrivateDataAsync(victim, secret);

        var before = await ReadEverythingAsync(victim);
        before.Values.Count(body => body.Contains(secret, StringComparison.Ordinal)).ShouldBeGreaterThan(3);
        var ids = before.Where(page => page.Value.Contains(secret, StringComparison.Ordinal))
            .SelectMany(page => GuidPattern().Matches(page.Value)).Select(m => Guid.Parse(m.Value)).Distinct().ToArray();
        ids.Length.ShouldBeInRange(5, 120);

        using var attacker = await CreateApprovedCompanyAsync(attackerType, $"Attacker {Guid.NewGuid():N}"[..20]);
        var leaks = new List<string>();
        foreach (var target in Targets().Where(t => t.Route.Contains('{', StringComparison.Ordinal)))
        {
            foreach (var id in ids)
            {
                using var response = await SendAsync(attacker, target, id);
                var body = await response.Content.ReadAsStringAsync();
                if (body.Contains(secret, StringComparison.Ordinal)
                    || (int)response.StatusCode >= 500
                    || (response.IsSuccessStatusCode && target.Route.Contains("/admin/", StringComparison.Ordinal)))
                {
                    leaks.Add($"{target.Method} {target.Route} -> {(int)response.StatusCode}");
                    break;
                }
            }
        }

        foreach (var (route, body) in await ReadEverythingAsync(attacker))
        {
            if (body.Contains(secret, StringComparison.Ordinal))
            {
                leaks.Add($"GET {route} lists the victim's data");
            }
        }

        leaks.ShouldBeEmpty();
        var after = await ReadEverythingAsync(victim);
        foreach (var (route, body) in before.Where(page => page.Value.Contains(secret, StringComparison.Ordinal)))
        {
            after[route].ShouldBe(body, $"{route} changed after the attack");
        }

        after.Values.ShouldNotContain(body => body.Contains(Tampered, StringComparison.Ordinal));
    }

    [GeneratedRegex("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")]
    private static partial Regex GuidPattern();

    [GeneratedRegex("\"(fromUtc|toUtc|generatedAtUtc)\":\"[^\"]+\"")]
    private static partial Regex ReportTime();

    [GeneratedRegex(@"\{[^}]+\}")]
    private static partial Regex RouteParameter();

    private List<Target> Targets()
        => [.. factory.Services.GetServices<EndpointDataSource>().SelectMany(s => s.Endpoints).OfType<RouteEndpoint>()
            .Select(e => (Route: "/" + e.RoutePattern.RawText!.TrimStart('/').Replace("{version:apiVersion}", "1", StringComparison.Ordinal),
                Methods: e.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods ?? ["GET"]))
            .SelectMany(e => e.Methods.Select(m => new Target(m, e.Route))).Distinct()];

    private static async Task<HttpResponseMessage> SendAsync(HttpClient client, Target target, Guid id)
    {
        using var request = new HttpRequestMessage(new HttpMethod(target.Method), RouteParameter().Replace(target.Route, id.ToString()));
        if (target.Route.EndsWith("/price-sheet-imports", StringComparison.Ordinal))
        {
            request.Content = new MultipartFormDataContent { { new ByteArrayContent([1, 2, 3]), "file", "prices.csv" } };
        }
        else if (target.Method is not ("GET" or "DELETE"))
        {
            // Plausible values for the common fields, so that requests get past validation to the ownership check.
            request.Content = new StringContent(
                $$"""
                {"name":"{{Tampered}}","title":"{{Tampered}}","body":"{{Tampered}}","description":"{{Tampered}}","code":"{{Tampered}}",
                "text":"{{Tampered}}","reason":"{{Tampered}}","note":"{{Tampered}}","price":1,"status":2,"mode":1,"type":1,"areaSqm":100,
                "city":"{{Tampered}}","district":"{{Tampered}}","permissionKeys":[],"overrides":[],"isActive":false,"rowVersion":"AAAAAAAAB9E="}
                """, Encoding.UTF8, "application/json");
        }

        return await client.SendAsync(request);
    }

    /// <summary>Every page a company can open without knowing an id.</summary>
    private async Task<Dictionary<string, string>> ReadEverythingAsync(HttpClient client)
    {
        var pages = new Dictionary<string, string>();
        // Downloading a file is written in the company log, so a download here would look like a change. CompanyControlApiTests covers whose rows a file holds.
        foreach (var target in Targets().Where(t => t.Method == "GET" && t.Route.StartsWith("/api/", StringComparison.Ordinal)
            && !t.Route.Contains('{', StringComparison.Ordinal) && !t.Route.EndsWith("/export", StringComparison.Ordinal)))
        {
            using var response = await client.GetAsync(target.Route);
            // Reports carry the moment they were made, which is not data.
            pages[target.Route] = response.IsSuccessStatusCode ? ReportTime().Replace(await response.Content.ReadAsStringAsync(), string.Empty) : string.Empty;
        }

        return pages;
    }

    private static async Task FillPrivateDataAsync(HttpClient victim, string secret)
    {
        // The project stays a draft, so no one outside the company may know that it exists.
        var project = (await (await victim.PostAsJsonAsync("/api/v1/developer/projects", new SaveProjectRequest(
            $"Project {secret}", ProjectType.Residential, "Cairo", "New Cairo", secret, null, null, 10m, 8))).Content.ReadFromJsonAsync<ProjectDto>())!;
        (await victim.PostAsJsonAsync("/api/v1/developer/units", new
        {
            projectId = project.Id, code = secret, type = 1, price = 5_000_000m, areaSqm = 150m, bedrooms = 3, bathrooms = 2,
        })).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await victim.PostAsJsonAsync("/api/v1/developer/posts", new SavePostRequest($"Post {secret}", secret, PostType.ProjectUpdate)))
            .IsSuccessStatusCode.ShouldBeTrue();
        (await victim.PostAsJsonAsync("/api/v1/team/groups", new CreateTeamGroupRequest($"Team {secret}", secret))).IsSuccessStatusCode.ShouldBeTrue();
        (await victim.PostAsJsonAsync("/api/v1/team/roles", new { name = $"Role {secret}", description = secret, permissions = new[] { "team.view" } }))
            .IsSuccessStatusCode.ShouldBeTrue();
    }

    private async Task<HttpClient> CreateApprovedCompanyAsync(CompanyType type, string name)
    {
        await factory.EnsurePlatformAdminAsync(AdminEmail, "AdminStr0ng!2026");
        var tag = Guid.NewGuid().ToString("N")[..8];
        var client = factory.CreateClient();
        var ownerEmail = $"owner.{tag}@sweep.eg";
        var registered = await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", new RegisterCompanyRequest(
            name, $"{name} SAE", type, "EG", $"CR-{tag}", $"TC-{tag}", type == CompanyType.Brokerage ? $"GOEIC-{tag}" : null,
            $"office.{tag}@sweep.eg", "+201000000001", "New Cairo", "Lead", $"Owner {tag}", ownerEmail, StrongPass, "+201000000002"));
        registered.StatusCode.ShouldBe(HttpStatusCode.Created);
        var companyId = (await registered.Content.ReadFromJsonAsync<CompanyRegistrationResponse>())!.CompanyId;

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
            var admin = await db.Users.IgnoreQueryFilters().FirstAsync(u => u.NormalizedEmail == AdminEmail.ToUpperInvariant());
            (await db.Companies.IgnoreQueryFilters().SingleAsync(c => c.Id == companyId)).Approve(admin.Id, DateTime.UtcNow);
            await db.SaveChangesAsync();
        }

        await factory.GrantPlanWithFeaturesAsync(companyId, type);

        using var login = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login")
        {
            Content = JsonContent.Create(new LoginRequest(ownerEmail, StrongPass, tag)),
        };
        login.Headers.Add(PlatformHeaderNames.ClientPlatform, "android");
        login.Headers.Add(PlatformHeaderNames.DeviceId, tag);
        var session = (await (await client.SendAsync(login)).Content.ReadFromJsonAsync<LoginOutcomeResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session.AccessToken);
        return client;
    }
}

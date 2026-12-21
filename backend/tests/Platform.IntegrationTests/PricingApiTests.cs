using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Pricing;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

public sealed class PricingApiTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string AdminEmail = "pricing-admin@platform.eg";
    private const string AdminPass = "AdminStr0ng!2026";
    private const string StrongPass = "StrongP@ss!2026";

    [Fact]
    public async Task GetPlans_CloudflareHeaderTakesPriorityOverDevelopmentTestHeader()
    {
        var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/pricing/plans?audience=developer");
        request.Headers.Add(PlatformHeaderNames.CloudflareCountry, "SA");
        request.Headers.Add(PlatformHeaderNames.TestCountry, "EG");

        var response = await client.SendAsync(request);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        response.Headers.Vary.ShouldContain(PlatformHeaderNames.CloudflareCountry);

        var body = await response.Content.ReadFromJsonAsync<RegionalPricingResponse>();
        body.ShouldNotBeNull();
        body.DetectedCountryCode.ShouldBe("SA");
        body.ResolvedCountryCode.ShouldBe("SA");
        body.Currency.ShouldBe("SAR");
        body.IsFallbackToDefault.ShouldBeFalse();
        body.Plans.Count.ShouldBe(3);
        body.Plans.Single(p => p.PlanCode == "starter").Amount.ShouldBe(900m);
    }

    [Fact]
    public async Task GetPlans_DevelopmentTestHeaderAndUnconfiguredFallbackAndMissingHeader_WorkEndToEnd()
    {
        var client = factory.CreateClient();

        // 1. Configured country via X-Test-Country in Development
        using (var egReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/pricing/plans"))
        {
            egReq.Headers.Add(PlatformHeaderNames.TestCountry, "EG");
            var egResp = await client.SendAsync(egReq);
            egResp.StatusCode.ShouldBe(HttpStatusCode.OK);
            var eg = await egResp.Content.ReadFromJsonAsync<RegionalPricingResponse>();
            eg.ShouldNotBeNull();
            eg.ResolvedCountryCode.ShouldBe("EG");
            eg.Currency.ShouldBe("EGP");
            eg.Plans.Single(p => p.PlanCode == "growth").Amount.ShouldBe(16500m);
        }

        // 2. Unconfigured country falls back seamlessly to DEFAULT (USD)
        using (var deReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/pricing/plans"))
        {
            deReq.Headers.Add(PlatformHeaderNames.TestCountry, "DE");
            var deResp = await client.SendAsync(deReq);
            deResp.StatusCode.ShouldBe(HttpStatusCode.OK);
            var de = await deResp.Content.ReadFromJsonAsync<RegionalPricingResponse>();
            de.ShouldNotBeNull();
            de.DetectedCountryCode.ShouldBe("DE");
            de.ResolvedCountryCode.ShouldBe(PricingConstants.DefaultCountryCode);
            de.Currency.ShouldBe("USD");
            de.IsFallbackToDefault.ShouldBeTrue();
        }

        // 3. No headers at all -> DEFAULT (USD)
        var defaultResp = await client.GetAsync("/api/v1/pricing/plans");
        defaultResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var fallback = await defaultResp.Content.ReadFromJsonAsync<RegionalPricingResponse>();
        fallback.ShouldNotBeNull();
        fallback.DetectedCountryCode.ShouldBe(PricingConstants.DefaultCountryCode);
        fallback.Currency.ShouldBe("USD");
        fallback.IsFallbackToDefault.ShouldBeTrue();
    }

    [Fact]
    public async Task GetPlans_InvalidAudience_ReturnsRfc7807ProblemDetails()
    {
        var client = factory.CreateClient();
        var response = await client.GetAsync("/api/v1/pricing/plans?audience=invalid");

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        response.Content.Headers.ContentType?.MediaType.ShouldBe("application/problem+json");
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("errorCode").GetString().ShouldBe("INVALID_AUDIENCE");
    }

    [Fact]
    public async Task AdminUpsertPrice_RequiresAuthorizationAndInvalidatesCacheImmediately()
    {
        var anonymous = factory.CreateClient();
        var unauth = await anonymous.PutAsJsonAsync(
            "/api/v1/pricing/admin/plans/starter/prices/KW",
            new UpsertPlanPriceRequest("KWD", 75m, 100m, IsActive: true));
        unauth.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // Prime cache for KW before it exists -> falls back to USD
        using (var beforeReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/pricing/plans?audience=developer"))
        {
            beforeReq.Headers.Add(PlatformHeaderNames.CloudflareCountry, "KW");
            var before = await (await anonymous.SendAsync(beforeReq)).Content.ReadFromJsonAsync<RegionalPricingResponse>();
            before.ShouldNotBeNull();
            before.IsFallbackToDefault.ShouldBeTrue();
            before.Currency.ShouldBe("USD");
        }

        // Platform Super Admin adds Kuwait (KW) price for starter
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        var adminClient = await LoginMobileAsync(AdminEmail, AdminPass, "pricing-admin-dev");

        var upsertResp = await adminClient.PutAsJsonAsync(
            "/api/v1/pricing/admin/plans/starter/prices/KW",
            new UpsertPlanPriceRequest("KWD", 75m, 100m, IsActive: true));
        upsertResp.StatusCode.ShouldBe(HttpStatusCode.OK);

        var updated = await upsertResp.Content.ReadFromJsonAsync<AdminPlanPriceResponse>();
        updated.ShouldNotBeNull();
        updated.CountryCode.ShouldBe("KW");
        updated.Currency.ShouldBe("KWD");
        updated.Amount.ShouldBe(75m);

        // Next public request with CF-IPCountry: KW gets KWD immediately (cache invalidated)
        using var afterReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/pricing/plans?audience=developer");
        afterReq.Headers.Add(PlatformHeaderNames.CloudflareCountry, "KW");
        var after = await (await anonymous.SendAsync(afterReq)).Content.ReadFromJsonAsync<RegionalPricingResponse>();
        after.ShouldNotBeNull();
        after.ResolvedCountryCode.ShouldBe("KW");
        after.Plans.Single(p => p.PlanCode == "starter").Currency.ShouldBe("KWD");
        after.Plans.Single(p => p.PlanCode == "starter").Amount.ShouldBe(75m);
    }

    [Fact]
    public async Task CheckoutQuote_IgnoresVpnHeadersAndLocksRegisteredCompanyCountry()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var client = factory.CreateClient();

        // Register a Developer company in Saudi Arabia ("SA")
        var regReq = new RegisterCompanyRequest(
            CompanyName: $"Riyadh Dev {tag}",
            LegalName: $"Riyadh Dev LLC {tag}",
            CompanyType: CompanyType.Developer,
            CountryCode: "SA",
            CommercialRegisterNo: $"CR-SA-{tag}",
            TaxCardNo: $"TC-SA-{tag}",
            GoeicRegistryNo: null,
            OfficialEmail: $"office.{tag}@riyadh.sa",
            PhoneNumber: "+966500000001",
            Address: "Olaya, Riyadh, Saudi Arabia",
            ContactPersonName: "Faisal",
            OwnerFullName: $"Owner {tag}",
            OwnerEmail: $"owner.{tag}@riyadh.sa",
            OwnerPassword: StrongPass,
            OwnerPhoneNumber: "+966500000002");

        var regResp = await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", regReq);
        regResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var registered = await regResp.Content.ReadFromJsonAsync<CompanyRegistrationResponse>();
        registered.ShouldNotBeNull();

        // Approve the company directly in IdentityDbContext (bypassing EG-only doc setup)
        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        using (var scope = factory.Services.CreateScope())
        {
            var identityDb = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
            var company = await identityDb.Companies.IgnoreQueryFilters().SingleAsync(c => c.Id == registered.CompanyId);
            var admin = await identityDb.Users.IgnoreQueryFilters().FirstAsync(u => u.NormalizedEmail == AdminEmail.ToUpperInvariant());
            company.Approve(admin.Id, DateTime.UtcNow);
            await identityDb.SaveChangesAsync();
        }

        var ownerClient = await LoginMobileAsync(regReq.OwnerEmail, StrongPass, $"ios-{tag}");

        // Send Egyptian VPN headers while requesting checkout quote -> MUST still lock SA / SAR!
        using var quoteReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/pricing/checkout-quote")
        {
            Content = JsonContent.Create(new CheckoutQuoteRequest("growth", PaymentBillingCountryCode: null))
        };
        quoteReq.Headers.Add(PlatformHeaderNames.CloudflareCountry, "EG");
        quoteReq.Headers.Add(PlatformHeaderNames.TestCountry, "EG");

        var quoteResp = await ownerClient.SendAsync(quoteReq);
        quoteResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var quote = await quoteResp.Content.ReadFromJsonAsync<CheckoutQuoteResponse>();
        quote.ShouldNotBeNull();
        quote.AuthoritativeCountryCode.ShouldBe("SA");
        quote.Currency.ShouldBe("SAR");
        quote.Amount.ShouldBe(1800m);
        quote.PricingSource.ShouldBe(PricingSources.RegisteredCompanyCountry);

        // Payment gateway reports a conflicting billing country ("EG") -> MUST return 409 Conflict!
        var conflictResp = await ownerClient.PostAsJsonAsync(
            "/api/v1/pricing/checkout-quote",
            new CheckoutQuoteRequest("growth", PaymentBillingCountryCode: "EG"));
        conflictResp.StatusCode.ShouldBe(HttpStatusCode.Conflict);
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
        var body = await resp.Content.ReadFromJsonAsync<LoginOutcomeResponse>();
        body.ShouldNotBeNull();
        body.AccessToken.ShouldNotBeNullOrWhiteSpace();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.AccessToken);
        return client;
    }
}

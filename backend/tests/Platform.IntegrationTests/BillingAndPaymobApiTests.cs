using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Platform.Modules.Billing.Application;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

public sealed partial class BillingAndPaymobApiTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    private const string AdminEmail = "billing-admin@platform.eg";
    private const string AdminPass = "AdminStr0ng!2026";
    private const string StrongPass = "StrongP@ss!2026";

    [Fact]
    public async Task GetBillingPricing_ResolvesAll4RegionsAndInternationalUsdFallback()
    {
        var client = factory.CreateClient();

        // 1. Egypt (EG -> EGP, BRK_FREE = 5 seats, DEV_STARTER = 11,400 actual / 15,200 display original)
        var eg = await GetCatalogWithHeaderAsync(client, PlatformHeaderNames.CloudflareCountry, "EG");
        eg.ResolvedRegion.ShouldBe("EG");
        eg.CurrencyCode.ShouldBe("EGP");
        eg.IsGeoLocked.ShouldBeFalse();
        eg.DeveloperPlans.Count.ShouldBe(3);
        eg.BrokeragePlans.Count.ShouldBe(4);
        eg.AddOns.Count.ShouldBe(3);
        eg.LaunchBoosts.Count.ShouldBe(3);

        var egStarter = eg.DeveloperPlans.Single(p => p.PlanCode == "DEV_STARTER");
        egStarter.ActualAmount.ShouldBe(11_400m);
        egStarter.DisplayOriginalAmount.ShouldBe(15_200m);
        egStarter.MarketingDiscountBadge.ShouldBe("-25%");

        var egFree = eg.BrokeragePlans.Single(p => p.PlanCode == "BRK_FREE");
        egFree.ActualAmount.ShouldBe(0m);
        egFree.DisplayOriginalAmount.ShouldBeNull();
        egFree.IncludedSeats.ShouldBe(5);

        // 2. Saudi Arabia (SA -> SAR, BRK_FREE = 3 seats)
        var sa = await GetCatalogWithHeaderAsync(client, PlatformHeaderNames.CloudflareCountry, "SA");
        sa.ResolvedRegion.ShouldBe("SA");
        sa.CurrencyCode.ShouldBe("SAR");
        sa.DeveloperPlans.Single(p => p.PlanCode == "DEV_STARTER").ActualAmount.ShouldBe(2_500m);
        sa.DeveloperPlans.Single(p => p.PlanCode == "DEV_STARTER").DisplayOriginalAmount.ShouldBe(3_350m);
        sa.BrokeragePlans.Single(p => p.PlanCode == "BRK_FREE").IncludedSeats.ShouldBe(3);
        sa.BrokeragePlans.Single(p => p.PlanCode == "BRK_VIP").ActualAmount.ShouldBe(1_990m);

        // 3. UAE (AE -> AED)
        var ae = await GetCatalogWithHeaderAsync(client, "X-Vercel-IP-Country", "AE");
        ae.ResolvedRegion.ShouldBe("AE");
        ae.CurrencyCode.ShouldBe("AED");
        ae.DeveloperPlans.Single(p => p.PlanCode == "DEV_GROWTH").ActualAmount.ShouldBe(5_500m);
        ae.BrokeragePlans.Single(p => p.PlanCode == "BRK_VIP").ActualAmount.ShouldBe(2_200m);

        // 4. Germany / Qatar / Missing header -> INTL (USD) fallback
        var de = await GetCatalogWithHeaderAsync(client, PlatformHeaderNames.CloudflareCountry, "DE");
        de.ResolvedRegion.ShouldBe("INTL");
        de.CurrencyCode.ShouldBe("USD");
        de.CurrencySymbol.ShouldBe("$");
        de.DeveloperPlans.Single(p => p.PlanCode == "DEV_STARTER").ActualAmount.ShouldBe(690m);
        de.DeveloperPlans.Single(p => p.PlanCode == "DEV_STARTER").DisplayOriginalAmount.ShouldBe(920m);
        de.BrokeragePlans.Single(p => p.PlanCode == "BRK_VIP").ActualAmount.ShouldBe(549m);
        de.BrokeragePlans.Single(p => p.PlanCode == "BRK_FREE").IncludedSeats.ShouldBe(3);

        var qa = await GetCatalogWithHeaderAsync(client, "X-Country-Code", "QA");
        qa.ResolvedRegion.ShouldBe("INTL");
        qa.CurrencyCode.ShouldBe("USD");

        var noHeaderResp = await client.GetAsync("/api/v1/billing/pricing");
        noHeaderResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var noHeader = await noHeaderResp.Content.ReadFromJsonAsync<BillingRegionalCatalogDto>();
        noHeader.ShouldNotBeNull();
        noHeader.ResolvedRegion.ShouldBe("INTL");
        noHeader.CurrencyCode.ShouldBe("USD");
    }

    [Fact]
    public async Task PaymobCheckoutAndWebhook_EnforcesKycVpnLockZeroDoubleDiscountHmacIdempotencyAndAutoVip()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var (brokCompanyId, brokClient) = await RegisterApproveAndLoginAsync(CompanyType.Brokerage, "EG", $"brok-{tag}");
        var (_, intlDevClient) = await RegisterApproveAndLoginAsync(CompanyType.Developer, "DE", $"dev-{tag}");

        // 1. Authenticated Egyptian Brokerage sending UAE VPN header + SA previewRegion -> MUST LOCK EG/EGP!
        using (var lockedReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/billing/pricing?previewRegion=SA"))
        {
            lockedReq.Headers.Add(PlatformHeaderNames.CloudflareCountry, "AE");
            var lockedResp = await brokClient.SendAsync(lockedReq);
            lockedResp.StatusCode.ShouldBe(HttpStatusCode.OK);
            var lockedCatalog = await lockedResp.Content.ReadFromJsonAsync<BillingRegionalCatalogDto>();
            lockedCatalog.ShouldNotBeNull();
            lockedCatalog.ResolvedRegion.ShouldBe("EG");
            lockedCatalog.CurrencyCode.ShouldBe("EGP");
            lockedCatalog.IsGeoLocked.ShouldBeTrue();
            lockedCatalog.ResolutionSource.ShouldBe("KycCompanyCountry");
        }

        // 2. Reject free plan & mismatched audience
        var freeResp = await brokClient.PostAsJsonAsync("/api/v1/billing/paymob/checkout", new CreatePaymobCheckoutRequest("BRK_FREE"));
        freeResp.StatusCode.ShouldBe(HttpStatusCode.BadRequest);

        var wrongAudience = await brokClient.PostAsJsonAsync("/api/v1/billing/paymob/checkout", new CreatePaymobCheckoutRequest("DEV_STARTER"));
        wrongAudience.StatusCode.ShouldBe(HttpStatusCode.BadRequest);

        var wrongAddon = await brokClient.PostAsJsonAsync("/api/v1/billing/paymob/checkout", new CreatePaymobCheckoutRequest("ADDON_SEAT_DEV"));
        wrongAddon.StatusCode.ShouldBe(HttpStatusCode.BadRequest);

        // 3. Create Paymob Checkout for BRK_VIP while spoofing AE VPN header -> locks EG / EGP / 1,140,000 piasters (NO double 25% discount!)
        var idemKey = $"vip-checkout-{tag}";
        using var checkoutReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/billing/paymob/checkout")
        {
            Content = JsonContent.Create(new CreatePaymobCheckoutRequest("BRK_VIP", 1, idemKey))
        };
        checkoutReq.Headers.Add(PlatformHeaderNames.CloudflareCountry, "AE");
        var checkoutResp = await brokClient.SendAsync(checkoutReq);
        checkoutResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var checkout = await checkoutResp.Content.ReadFromJsonAsync<PaymobCheckoutResponse>();
        checkout.ShouldNotBeNull();
        checkout.PlanCode.ShouldBe("BRK_VIP");
        checkout.RegionCode.ShouldBe("EG");
        checkout.CurrencyCode.ShouldBe("EGP");
        checkout.AmountCents.ShouldBe(1_140_000L); // EXACT 11,400 EGP * 100 — never discounted a second time!
        checkout.CheckoutUrl.ShouldNotBeNullOrWhiteSpace();

        // 4. Idempotent checkout replay returns identical TransactionId
        var replayResp = await brokClient.PostAsJsonAsync("/api/v1/billing/paymob/checkout", new CreatePaymobCheckoutRequest("BRK_VIP", 1, idemKey));
        replayResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var replayed = await replayResp.Content.ReadFromJsonAsync<PaymobCheckoutResponse>();
        replayed.ShouldNotBeNull();
        replayed.TransactionId.ShouldBe(checkout.TransactionId);

        // 5. Cross-tenant isolation: German Developer cannot view Egyptian Brokerage's transaction (404)
        var crossTenantResp = await intlDevClient.GetAsync($"/api/v1/billing/transactions/{checkout.TransactionId}");
        crossTenantResp.StatusCode.ShouldBe(HttpStatusCode.NotFound);

        // 6. Webhook with INVALID HMAC -> 401 Unauthorized
        var publicClient = factory.CreateClient();
        var secret = factory.Services.GetRequiredService<IOptions<PaymobOptions>>().Value.ResolveHmacSecret("EG");
        var validWebhookJson = BuildPaymobWebhookJson(checkout.TransactionId, paymobId: 901001, amountCents: 1_140_000L, currency: "EGP", success: true);
        var validHmac = SignWebhook(secret, validWebhookJson);

        var badHmacResp = await publicClient.PostAsync(
            "/api/v1/billing/paymob/webhook?hmac=deadbeef0000000000000000",
            new StringContent(validWebhookJson, Encoding.UTF8, "application/json"));
        badHmacResp.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // 7. Create a second tx to prove TAMPERED AMOUNT with valid HMAC returns 409 Conflict!
        var tamperCheckoutResp = await brokClient.PostAsJsonAsync("/api/v1/billing/paymob/checkout", new CreatePaymobCheckoutRequest("BRK_PRO", 1, $"tamper-{tag}"));
        tamperCheckoutResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var tamperCheckout = await tamperCheckoutResp.Content.ReadFromJsonAsync<PaymobCheckoutResponse>();
        tamperCheckout.ShouldNotBeNull();
        tamperCheckout.AmountCents.ShouldBe(340_000L); // 3,400 EGP * 100

        var tamperedJson = BuildPaymobWebhookJson(tamperCheckout.TransactionId, paymobId: 901002, amountCents: 100L, currency: "EGP", success: true);
        var tamperedHmac = SignWebhook(secret, tamperedJson);
        var tamperResp = await publicClient.PostAsync(
            $"/api/v1/billing/paymob/webhook?hmac={tamperedHmac}",
            new StringContent(tamperedJson, Encoding.UTF8, "application/json"));
        tamperResp.StatusCode.ShouldBe(HttpStatusCode.Conflict);

        // 8. Valid signed webhook for BRK_VIP -> 200 OK, activates subscription AND sets Companies.IsPlatformVip = true!
        var okWebhookResp = await publicClient.PostAsync(
            $"/api/v1/billing/paymob/webhook?hmac={validHmac}",
            new StringContent(validWebhookJson, Encoding.UTF8, "application/json"));
        okWebhookResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var webhookResult = await okWebhookResp.Content.ReadFromJsonAsync<PaymobWebhookProcessResult>();
        webhookResult.ShouldNotBeNull();
        webhookResult.Processed.ShouldBeTrue();
        webhookResult.DuplicateIgnored.ShouldBeFalse();
        webhookResult.Status.ShouldBe("Succeeded");

        var sub = await brokClient.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/billing/subscription");
        sub.ShouldNotBeNull();
        sub.PlanCode.ShouldBe("BRK_VIP");
        sub.RegionCode.ShouldBe("EG");
        sub.CurrencyCode.ShouldBe("EGP");
        sub.LockedActualAmount.ShouldBe(11_400m);
        sub.GrantsPlatformVip.ShouldBeTrue();
        var originalPeriodEnd = sub.CurrentPeriodEndUtc;

        // Verify Companies.IsPlatformVip == true automatically in IdentityDbContext!
        using (var scope = factory.Services.CreateScope())
        {
            var idDb = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
            var company = await idDb.Companies.AsNoTracking().IgnoreQueryFilters().SingleAsync(c => c.Id == brokCompanyId);
            company.IsPlatformVip.ShouldBeTrue();
        }

        // 9. Duplicate webhook replay -> 200 OK (duplicateIgnored = true) and MUST NOT double-extend period!
        var dupResp = await publicClient.PostAsync(
            $"/api/v1/billing/paymob/webhook?hmac={validHmac}",
            new StringContent(validWebhookJson, Encoding.UTF8, "application/json"));
        dupResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var dupResult = await dupResp.Content.ReadFromJsonAsync<PaymobWebhookProcessResult>();
        dupResult.ShouldNotBeNull();
        dupResult.DuplicateIgnored.ShouldBeTrue();
        dupResult.Processed.ShouldBeFalse();

        var subAfterReplay = await brokClient.GetFromJsonAsync<TenantSubscriptionDto>("/api/v1/billing/subscription");
        subAfterReplay.ShouldNotBeNull();
        subAfterReplay.CurrentPeriodEndUtc.ShouldBe(originalPeriodEnd);

        // 10. German Developer (DE -> INTL USD fallback) checkout & sandbox completion -> 690 USD = 69,000 cents
        var intlCheckoutResp = await intlDevClient.PostAsJsonAsync(
            "/api/v1/billing/paymob/checkout",
            new CreatePaymobCheckoutRequest("DEV_STARTER", 1, $"intl-dev-{tag}"));
        intlCheckoutResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var intlCheckout = await intlCheckoutResp.Content.ReadFromJsonAsync<PaymobCheckoutResponse>();
        intlCheckout.ShouldNotBeNull();
        intlCheckout.RegionCode.ShouldBe("INTL");
        intlCheckout.CurrencyCode.ShouldBe("USD");
        intlCheckout.AmountCents.ShouldBe(69_000L);

        var sandboxResp = await intlDevClient.PostAsync($"/api/v1/billing/paymob/sandbox-complete/{intlCheckout.TransactionId}", null);
        sandboxResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var intlTx = await intlDevClient.GetFromJsonAsync<PaymentTransactionDto>($"/api/v1/billing/transactions/{intlCheckout.TransactionId}");
        intlTx.ShouldNotBeNull();
        intlTx.Status.ShouldBe(PaymentTransactionStatus.Succeeded);
        intlTx.PaidAmountCents.ShouldBe(69_000L);
    }

    private static async Task<BillingRegionalCatalogDto> GetCatalogWithHeaderAsync(HttpClient client, string headerName, string headerValue)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, "/api/v1/billing/pricing");
        req.Headers.Add(headerName, headerValue);
        var resp = await client.SendAsync(req);
        resp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var dto = await resp.Content.ReadFromJsonAsync<BillingRegionalCatalogDto>();
        dto.ShouldNotBeNull();
        return dto;
    }

    private static string BuildPaymobWebhookJson(Guid transactionId, int paymobId, long amountCents, string currency, bool success, bool refunded = false, long refundedCents = 0)
    {
        var payload = new
        {
            type = "TRANSACTION",
            obj = new
            {
                id = paymobId,
                pending = false,
                amount_cents = amountCents,
                success,
                is_auth = false,
                is_capture = false,
                is_standalone_payment = true,
                is_voided = false,
                is_refunded = refunded,
                refunded_amount_cents = refundedCents,
                is_3d_secure = true,
                integration_id = 4821001,
                has_parent_transaction = false,
                order = new { id = paymobId + 5000, merchant_order_id = transactionId.ToString("D") },
                created_at = "2026-12-22T02:40:00.000000Z",
                currency,
                error_occured = false,
                owner = 777,
                source_data = new { pan = "4242", sub_type = "Visa", type = "card" }
            }
        };
        return JsonSerializer.Serialize(payload);
    }

    private static string SignWebhook(string secret, string webhookJson)
    {
        using var doc = JsonDocument.Parse(webhookJson);
        return PaymobHmacVerifier.ComputeHmacSha512Hex(secret, PaymobHmacVerifier.BuildConcatenatedPayload(doc.RootElement.GetProperty("obj")));
    }

    private async Task<(Guid CompanyId, HttpClient Client)> RegisterApproveAndLoginAsync(CompanyType companyType, string countryCode, string tag)
    {
        var anon = factory.CreateClient();
        var regReq = new RegisterCompanyRequest(
            CompanyName: $"Billing Co {tag}",
            LegalName: $"Billing Legal {tag} LLC",
            CompanyType: companyType,
            CountryCode: countryCode,
            CommercialRegisterNo: $"CR-{tag}",
            TaxCardNo: $"TC-{tag}",
            GoeicRegistryNo: null,
            OfficialEmail: $"office.{tag}@billing-test.io",
            PhoneNumber: "+201000000111",
            Address: "Business District",
            ContactPersonName: "Tariq",
            OwnerFullName: $"Owner {tag}",
            OwnerEmail: $"owner.{tag}@billing-test.io",
            OwnerPassword: StrongPass,
            OwnerPhoneNumber: "+201000000222");

        var regResp = await anon.PostAsJsonAsync("/api/v1/onboarding/companies/register", regReq);
        regResp.StatusCode.ShouldBe(HttpStatusCode.Created);
        var registered = await regResp.Content.ReadFromJsonAsync<CompanyRegistrationResponse>();
        registered.ShouldNotBeNull();

        await factory.EnsurePlatformAdminAsync(AdminEmail, AdminPass);
        using (var scope = factory.Services.CreateScope())
        {
            var identityDb = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
            var company = await identityDb.Companies.IgnoreQueryFilters().SingleAsync(c => c.Id == registered.CompanyId);
            var admin = await identityDb.Users.IgnoreQueryFilters().FirstAsync(u => u.NormalizedEmail == AdminEmail.ToUpperInvariant());
            company.Approve(admin.Id, DateTime.UtcNow);
            await identityDb.SaveChangesAsync();
        }

        return (registered.CompanyId, await LoginAsync(regReq.OwnerEmail, tag));
    }

    private async Task<HttpClient> LoginAsync(string email, string tag, string password = StrongPass)
    {
        var authed = factory.CreateClient();
        using var loginReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login")
        {
            Content = JsonContent.Create(new LoginRequest(email, password, $"device-{tag}"))
        };
        loginReq.Headers.Add(PlatformHeaderNames.ClientPlatform, "android");
        loginReq.Headers.Add(PlatformHeaderNames.DeviceId, $"device-{tag}");
        var loginResp = await authed.SendAsync(loginReq);
        loginResp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var outcome = await loginResp.Content.ReadFromJsonAsync<LoginOutcomeResponse>();
        outcome.ShouldNotBeNull();
        outcome.AccessToken.ShouldNotBeNullOrWhiteSpace();
        authed.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", outcome.AccessToken);
        return authed;
    }
}

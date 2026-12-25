using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Infrastructure.Http;
using Platform.Infrastructure.Spreadsheets;
using Platform.Modules.Billing.Application;
using Platform.Modules.Billing.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;

namespace Platform.Modules.Billing.Endpoints;

internal static class BillingEndpoints
{
    private static readonly string ManageBilling = PlatformPermissions.PolicyNameFor(PlatformPermissions.Billing.Manage);

    public static RouteGroupBuilder MapBillingModuleEndpoints(this RouteGroupBuilder v1)
    {
        var billing = v1.MapGroup("/billing").WithTags("Billing — Multi-Region Geo-Pricing & Paymob");

        // 1. Public / Authenticated 4-Region Geo-Pricing Catalog (EG/SA/AE/INTL USD fallback)
        billing.MapGet("/pricing", async (
            string? previewRegion,
            IBillingPricingService svc,
            HttpContext http,
            CancellationToken ct) =>
        {
            http.Response.Headers.Append("Vary", PlatformHeaderNames.CloudflareCountry);
            return Results.Ok(await svc.GetRegionalCatalogAsync(previewRegion, ct));
        })
        .AllowAnonymous()
        .WithName("GetBillingRegionalPricing");

        // 2. Authenticated Tenant Subscription & Transaction History
        billing.MapGet("/subscription", async (IPaymobCheckoutService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetMySubscriptionAsync(ct)).ToHttpResult(http))
            .RequireAuthorization("ApprovedCompanyOnly")
            .WithName("GetMySubscription");

        billing.MapGet("/usage", async (CompanyEntitlementService svc, ITenantContext caller, CancellationToken ct)
            => Results.Ok(await svc.GetUsageAsync(caller.TenantId!.Value, ct)))
            .RequireAuthorization("ApprovedCompanyOnly", ManageBilling)
            .WithName("GetMyUsage");

        billing.MapGet("/transactions", async (int? page, int? pageSize, IPaymobCheckoutService svc, HttpContext http, CancellationToken ct)
            => (await svc.ListMyTransactionsAsync(page ?? 1, pageSize ?? 25, ct)).ToHttpResult(http))
            .RequireAuthorization("ApprovedCompanyOnly", ManageBilling)
            .WithName("ListMyPaymentTransactions");

        billing.MapGet("/transactions/{transactionId:guid}", async (Guid transactionId, IPaymobCheckoutService svc, HttpContext http, CancellationToken ct)
            => (await svc.GetMyTransactionByIdAsync(transactionId, ct)).ToHttpResult(http))
            .RequireAuthorization("ApprovedCompanyOnly", ManageBilling)
            .WithName("GetMyPaymentTransaction");

        // 3. Paymob Unified Checkout (Server-Side Price Authority — Rate-Limited, Idempotent)
        billing.MapPost("/paymob/checkout", async (
            CreatePaymobCheckoutRequest request,
            IPaymobCheckoutService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.CreateCheckoutAsync(request, ct)).ToHttpResult(http, created: true))
            .RequireAuthorization("ApprovedCompanyOnly", ManageBilling)
            .RequireRateLimiting(RateLimitPolicies.Credentials)
            .ValidateRequest<CreatePaymobCheckoutRequest>()
            .WithName("CreatePaymobCheckout");

        billing.MapPost("/discount-codes/check", async (CheckDiscountRequest request, IDiscountCodeService svc, HttpContext http, CancellationToken ct)
            => (await svc.CheckAsync(request, ct)).ToHttpResult(http))
            .RequireAuthorization("ApprovedCompanyOnly", ManageBilling)
            .RequireRateLimiting(RateLimitPolicies.Credentials)
            .ValidateRequest<CheckDiscountRequest>();

        // 4. Paymob Webhook Callback (Public, Strict Constant-Time HMAC-SHA512 Verification)
        billing.MapPost("/paymob/webhook", async (
            string? hmac,
            HttpContext http,
            IPaymobCheckoutService svc,
            CancellationToken ct) =>
        {
            using var reader = new StreamReader(http.Request.Body);
            var rawBody = await reader.ReadToEndAsync(ct);
            var result = await svc.ProcessWebhookAsync(rawBody, hmac, ct);
            return result.ToHttpResult(http);
        })
        .AllowAnonymous()
        .WithName("HandlePaymobWebhook");

        // 5. Development / Sandbox Simulator (Strictly disabled outside Development / Sandbox!)
        billing.MapPost("/paymob/sandbox-complete/{transactionId:guid}", async (
            Guid transactionId,
            IPaymobCheckoutService svc,
            HttpContext http,
            CancellationToken ct) =>
            (await svc.SimulateSandboxSuccessAsync(transactionId, ct)).ToHttpResult(http))
            .RequireAuthorization("ApprovedCompanyOnly", ManageBilling)
            .WithName("SimulatePaymobSandboxComplete");

        var admin = v1.MapGroup("/admin/billing")
            .RequireAuthorization("PlatformAdminOnly", PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.BillingView))
            .WithTags("Platform Admin — Billing");
        admin.MapGet("/summary", async (IAdminBillingService svc, CancellationToken ct)
            => Results.Ok(await svc.GetSummaryAsync(ct)));
        admin.MapGet("/subscriptions", async (SubscriptionStatus? status, int? page, int? pageSize, IAdminBillingService svc, CancellationToken ct)
            => Results.Ok(await svc.ListSubscriptionsAsync(status, page ?? 1, pageSize ?? 25, ct)));

        admin.MapGet("/companies/{companyId:guid}", async (Guid companyId, IAdminCompanyBillingService svc, CancellationToken ct)
            => Results.Ok(await svc.GetAsync(companyId, ct)));
        admin.MapGet("/companies", async (DateOnly? month, CompanyType? type, CompanyPlanState? state, string? search, int? page, int? pageSize, ICompanyUsageReportService svc, CancellationToken ct)
            => Results.Ok(await svc.ListAsync(new CompanyUsageFilter(month, type, state, search), page ?? 1, pageSize ?? 25, ct)));
        admin.MapGet("/companies/export", async (DateOnly? month, CompanyType? type, CompanyPlanState? state, string? search, string? lang, ICompanyUsageReportService svc, CancellationToken ct)
            => Results.File(await svc.ExportAsync(new CompanyUsageFilter(month, type, state, search), lang != "en", ct), Workbook.ContentType, "yallabroker-company-usage.xlsx"));
        admin.MapGet("/revenue/export", async (string? lang, IAdminCompanyBillingService svc, CancellationToken ct)
            => Results.File(await svc.ExportRevenueAsync(lang != "en", ct), Workbook.ContentType, "yallabroker-revenue.xlsx"));
        admin.MapGet("/discount-codes", async (IDiscountCodeService svc, CancellationToken ct) => Results.Ok(await svc.ListAsync(ct)));

        var manage = PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.BillingManage);
        admin.MapPost("/companies/{companyId:guid}/plan", async (Guid companyId, GrantPlanRequest request, IAdminCompanyBillingService svc, HttpContext http, CancellationToken ct)
            => (await svc.GrantPlanAsync(companyId, request, ct)).ToHttpResult(http)).ValidateRequest<GrantPlanRequest>().RequireAuthorization(manage);
        admin.MapPost("/companies/{companyId:guid}/ai-messages", async (Guid companyId, GrantAiMessagesRequest request, IAdminCompanyBillingService svc, HttpContext http, CancellationToken ct)
            => (await svc.GrantAiMessagesAsync(companyId, request, ct)).ToHttpResult(http)).ValidateRequest<GrantAiMessagesRequest>().RequireAuthorization(manage);
        admin.MapPut("/prices/{planCode}/{regionCode}", async (string planCode, string regionCode, SavePriceRequest request, IAdminCompanyBillingService svc, HttpContext http, CancellationToken ct)
            => (await svc.SavePriceAsync(planCode, regionCode, request, ct)).ToHttpResult(http)).ValidateRequest<SavePriceRequest>().RequireAuthorization(manage);
        admin.MapPost("/discount-codes", async (SaveDiscountCodeRequest request, IDiscountCodeService svc, HttpContext http, CancellationToken ct)
            => (await svc.CreateAsync(request, ct)).ToHttpResult(http, created: true)).ValidateRequest<SaveDiscountCodeRequest>().RequireAuthorization(manage);
        admin.MapPost("/discount-codes/{id:guid}/stop", async (Guid id, IDiscountCodeService svc, HttpContext http, CancellationToken ct)
            => (await svc.StopAsync(id, ct)).ToHttpResult(http)).RequireAuthorization(manage);

        return v1;
    }
}

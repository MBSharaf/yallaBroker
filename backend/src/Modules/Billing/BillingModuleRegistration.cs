using FluentValidation;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Billing.Application;
using Platform.Modules.Billing.Endpoints;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.Billing;

public static class BillingModuleRegistration
{
    public static IServiceCollection AddBillingModule(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        var paymobOptions = new PaymobOptions { UseSandbox = environment.IsDevelopment() };
        configuration.GetSection(PaymobOptions.SectionName).Bind(paymobOptions);
        paymobOptions.CheckoutRedirectBaseUrl = configuration["WEB_APP_BASE_URL"] ?? paymobOptions.CheckoutRedirectBaseUrl;
        if (bool.TryParse(configuration["PAYMOB_USE_SANDBOX"], out var sandboxFlag))
        {
            paymobOptions.UseSandbox = sandboxFlag;
        }
        if (paymobOptions.UseSandbox && environment.IsProduction())
        {
            throw new InvalidOperationException("PAYMOB_USE_SANDBOX activates plans without payment. Turn it off in Production.");
        }

        if (!string.IsNullOrWhiteSpace(configuration["PAYMOB_SANDBOX_HMAC_SECRET"]))
        {
            paymobOptions.SandboxHmacSecret = configuration["PAYMOB_SANDBOX_HMAC_SECRET"]!;
        }

        BindRegionEnv(configuration, paymobOptions, "EG", "https://accept.paymob.com");
        BindRegionEnv(configuration, paymobOptions, "SA", "https://ksa.paymob.com");
        BindRegionEnv(configuration, paymobOptions, "AE", "https://uae.paymob.com");
        BindRegionEnv(configuration, paymobOptions, "INTL", "https://accept.paymob.com");

        services.AddSingleton(Options.Create(paymobOptions));

        var useSqlite = configuration.GetValue<bool>("Testing:UseSqlite");
        if (!useSqlite)
        {
            var connectionString = configuration.GetSqlServerConnectionString();
            if (string.IsNullOrWhiteSpace(connectionString))
            {
                throw new InvalidOperationException("SQL Server connection string is missing for BillingDbContext.");
            }

            services.AddDbContext<BillingDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(typeof(BillingDbContext).Assembly.FullName);
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", BillingDbContext.Schema);
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        }

        services.AddHttpClient(PaymobCheckoutService.HttpClientName, client =>
        {
            client.Timeout = TimeSpan.FromSeconds(20);
        });

        services.AddScoped<IGeoRegionResolver, GeoRegionResolver>();
        services.AddScoped<IBillingPricingService, BillingPricingService>();
        services.AddScoped<IPaymobCheckoutService, PaymobCheckoutService>();
        services.AddScoped<IAdminBillingService, AdminBillingService>();
        services.AddScoped<IAdminCompanyBillingService, AdminCompanyBillingService>();
        services.AddScoped<IDiscountCodeService, DiscountCodeService>();
        services.AddScoped<IValidator<GrantPlanRequest>, GrantPlanValidator>();
        services.AddScoped<IValidator<GrantAiMessagesRequest>, GrantAiMessagesValidator>();
        services.AddScoped<IValidator<SavePriceRequest>, SavePriceValidator>();
        services.AddScoped<IValidator<SaveDiscountCodeRequest>, SaveDiscountCodeValidator>();
        services.AddScoped<IValidator<CheckDiscountRequest>, CheckDiscountValidator>();
        services.AddScoped<IBillingFulfillmentService, BillingFulfillmentService>();
        services.AddScoped<CompanyEntitlementService>();
        services.AddScoped<CompanyUsageReportService>();
        services.AddScoped<ICompanyUsageReportService>(sp => sp.GetRequiredService<CompanyUsageReportService>());
        services.AddScoped<IBillingNoticeService, BillingNoticeService>();
        services.AddScoped<ICompanyEntitlementReader>(sp => sp.GetRequiredService<CompanyEntitlementService>());
        services.AddScoped<IAiMessageQuota>(sp => sp.GetRequiredService<CompanyEntitlementService>());
        services.AddScoped<IValidator<CreatePaymobCheckoutRequest>, CreatePaymobCheckoutRequestValidator>();

        return services;
    }

    public static RouteGroupBuilder MapBillingEndpoints(this RouteGroupBuilder v1Group)
    {
        v1Group.MapBillingModuleEndpoints();
        return v1Group;
    }

    private static void BindRegionEnv(IConfiguration config, PaymobOptions options, string region, string defaultBaseUrl)
    {
        if (!options.Regions.TryGetValue(region, out var cfg))
        {
            cfg = new PaymobRegionSettings { ApiBaseUrl = defaultBaseUrl };
            options.Regions[region] = cfg;
        }

        cfg.ApiBaseUrl = config[$"PAYMOB_{region}_API_BASE_URL"] ?? cfg.ApiBaseUrl;
        cfg.SecretKey = config[$"PAYMOB_{region}_SECRET_KEY"] ?? cfg.SecretKey;
        cfg.PublicKey = config[$"PAYMOB_{region}_PUBLIC_KEY"] ?? cfg.PublicKey;
        cfg.HmacSecret = config[$"PAYMOB_{region}_HMAC_SECRET"] ?? cfg.HmacSecret;

        var rawIds = config[$"PAYMOB_{region}_INTEGRATION_IDS"];
        if (!string.IsNullOrWhiteSpace(rawIds))
        {
            cfg.PaymentMethodIntegrationIds = rawIds
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(s => int.TryParse(s, out var v) ? v : 0)
                .Where(v => v > 0)
                .ToArray();
        }
    }
}

using FluentValidation;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Application.Drawings;
using Platform.Modules.Catalog.Application.Import;
using Platform.Modules.Catalog.Endpoints;
using Platform.Modules.Catalog.Persistence;

namespace Platform.Modules.Catalog;

public static class CatalogModuleRegistration
{
    public static IServiceCollection AddCatalogModule(this IServiceCollection services, IConfiguration configuration)
    {
        if (!configuration.GetValue<bool>("Testing:UseSqlite"))
        {
            var connectionString = configuration.GetSqlServerConnectionString();
            services.AddDbContext<CatalogDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", CatalogDbContext.Schema);
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>(),
                    sp.GetRequiredService<MarketVersion>(),
                    new FirstRowsHint());
            });
        }

        services.AddHttpClient("AiParsing", client =>
        {
            var timeoutSeconds = configuration.GetValue("AI_PARSING_TIMEOUT_SECONDS", 15);
            client.Timeout = TimeSpan.FromSeconds(Math.Clamp(timeoutSeconds, 3, 45));
        });
        services.AddHttpClient(DrawingSender.HttpClientName, client => client.Timeout = TimeSpan.FromSeconds(15));
        services.AddSingleton<DrawingSettings>();
        services.AddScoped<DrawingService>();
        services.AddScoped<DrawingSender>();
        services.AddScoped<DrawingInbox>();
        if (configuration.GetValue("Drawings:WorkerEnabled", defaultValue: true))
        {
            services.AddHostedService<DrawingWorker>();
        }

        services.AddScoped<PublicListing>();
        services.AddScoped<IColumnMappingAdvisor, HybridColumnMappingAdvisor>();
        services.AddScoped<IInventoryService, InventoryService>();
        services.AddScoped<UnitExport>();
        services.AddScoped<PriceGuard>();
        services.AddScoped<IPriceApprovalService, PriceApprovalService>();
        services.AddScoped<IDeveloperService, DeveloperService>();
        services.AddScoped<ICatalogAssetService, CatalogAssetService>();
        services.AddScoped<IPostService, PostService>();
        services.AddScoped<IOfferService, OfferService>();
        services.AddScoped<IVisibilityGrantService, VisibilityGrantService>();
        services.AddScoped<IImportService, ImportService>();
        services.AddSingleton<MarketVersion>();
        services.AddScoped<MarketUnitSearch>();
        services.AddScoped<Platform.Shared.Contracts.IMarketplaceCatalogReader, MarketplaceCatalogReader>();
        services.AddScoped<Platform.Shared.Contracts.ICatalogNotificationReader, CatalogNotificationReader>();
        services.AddScoped<Platform.Shared.Contracts.ICatalogUnitLifecycleWriter, CatalogUnitLifecycleWriter>();
        services.AddScoped<Platform.Shared.Contracts.IVipPartnerMembershipReader, VipPartnerMembershipReader>();
        services.AddScoped<Platform.Shared.Contracts.ICatalogReportReader, CatalogReportReader>();
        services.AddScoped<Platform.Shared.Contracts.ICatalogAdminBridge, CatalogAdminBridge>();
        services.AddScoped<Platform.Shared.Contracts.ICompanyProjectCounter, CompanyProjectCounter>();
        services.AddScoped<EarlyAccessReleaser>();

        // When Hangfire is enabled on SQL Server, DatabaseStartup registers EarlyAccessReleaser as a recurring Hangfire job.
        // Fall back to the PeriodicTimer worker only when Hangfire is disabled.
        var hangfireEnabled = !configuration.GetValue<bool>("Testing:UseSqlite") && configuration.GetValue("Hangfire:Enabled", defaultValue: true);
        if (!hangfireEnabled && configuration.GetValue("EarlyAccess:WorkerEnabled", defaultValue: true))
        {
            services.AddHostedService<EarlyAccessWorker>();
        }

        services.AddValidatorsFromAssemblyContaining<SaveProjectValidator>();
        return services;
    }

    public static RouteGroupBuilder MapCatalogEndpoints(this RouteGroupBuilder v1) => v1.MapCatalogModuleEndpoints();
}

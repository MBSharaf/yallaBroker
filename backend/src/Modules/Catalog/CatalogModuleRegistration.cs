using FluentValidation;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Catalog.Application;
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
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        }

        services.AddHttpClient("AiParsing");
        services.AddScoped<IColumnMappingAdvisor, HybridColumnMappingAdvisor>();
        services.AddScoped<InventoryService>();
        services.AddScoped<DeveloperService>();
        services.AddScoped<CatalogMediaAndContentService>();
        services.AddScoped<ImportService>();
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

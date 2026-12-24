using FluentValidation;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Marketplace.Application;
using Platform.Modules.Marketplace.Endpoints;
using Platform.Modules.Marketplace.Persistence;

namespace Platform.Modules.Marketplace;

public static class MarketplaceModuleRegistration
{
    public static IServiceCollection AddMarketplaceModule(this IServiceCollection services, IConfiguration configuration)
    {
        if (!configuration.GetValue<bool>("Testing:UseSqlite"))
        {
            var connectionString = configuration.GetSqlServerConnectionString();
            services.AddDbContext<MarketplaceDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", MarketplaceDbContext.Schema);
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        }

        services.AddScoped<IMarketplaceCommunityService, MarketplaceCommunityService>();
        services.AddScoped<IMarketplaceSavedService, MarketplaceSavedService>();
        services.AddScoped<UnitCommissionTags>();
        services.AddScoped<ISponsoredSlotService, SponsoredSlotService>();
        services.AddScoped<IDeveloperCampaignService, DeveloperCampaignService>();
        services.AddScoped<IMarketplaceDiscoveryService, MarketplaceDiscoveryService>();
        services.AddScoped<Platform.Shared.Contracts.ILaunchBoostFulfillment, LaunchBoostFulfillment>();
        services.AddScoped<Platform.Shared.Contracts.IMarketplaceBoostReader, MarketplaceBoostReader>();
        services.AddScoped<Platform.Shared.Contracts.IMarketplaceBrokerageReader, MarketplaceBrokerageReader>();
        services.AddScoped<Platform.Shared.Contracts.IMarketplaceAdminMetricsReader, MarketplaceAdminMetricsReader>();
        services.AddScoped<IValidator<SaveCommunityRequest>, SaveCommunityValidator>();
        services.AddScoped<IValidator<SaveItemRequest>, SaveItemValidator>();
        services.AddScoped<IValidator<AssignPostCommunitiesRequest>, AssignPostCommunitiesValidator>();
        services.AddScoped<IValidator<CreateSponsoredCampaignRequest>, CreateSponsoredCampaignValidator>();
        services.AddScoped<IValidator<UpdateSponsoredCampaignRequest>, UpdateSponsoredCampaignValidator>();

        return services;
    }

    public static RouteGroupBuilder MapMarketplaceEndpoints(this RouteGroupBuilder v1) => v1.MapMarketplaceModuleEndpoints();
}

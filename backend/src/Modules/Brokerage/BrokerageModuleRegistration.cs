using FluentValidation;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Brokerage.Application;
using Platform.Modules.Brokerage.Endpoints;
using Platform.Modules.Brokerage.Persistence;

namespace Platform.Modules.Brokerage;

public static class BrokerageModuleRegistration
{
    public static IServiceCollection AddBrokerageModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        if (!configuration.GetValue<bool>("Testing:UseSqlite"))
        {
            var connectionString = configuration.GetSqlServerConnectionString();
            if (string.IsNullOrWhiteSpace(connectionString))
            {
                throw new InvalidOperationException("SQL Server connection string is missing for BrokerageDbContext.");
            }

            services.AddDbContext<BrokerageDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(typeof(BrokerageDbContext).Assembly.FullName);
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", "brk");
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        }

        services.AddScoped<IBrokerageProfileService, BrokerageProfileService>();
        services.AddScoped<IBrokerageWorkspaceService, BrokerageWorkspaceService>();
        services.AddScoped<IValidator<UpdateBrokerageProfileRequest>, UpdateBrokerageProfileRequestValidator>();

        return services;
    }

    public static RouteGroupBuilder MapBrokerageEndpoints(this RouteGroupBuilder v1)
    {
        v1.MapBrokerageModuleEndpoints();
        return v1;
    }
}

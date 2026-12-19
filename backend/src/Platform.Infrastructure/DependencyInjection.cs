using Hangfire;
using Hangfire.SqlServer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Infrastructure.Services;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;

namespace Platform.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddPlatformInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<IDateTimeProvider, SystemDateTimeProvider>();

        services.AddScoped<TenantContext>();
        services.AddScoped<ITenantContext>(sp => sp.GetRequiredService<TenantContext>());

        services.AddScoped<TenantSessionContextInterceptor>();
        services.AddScoped<AuditAndSoftDeleteInterceptor>();

        var connectionString = configuration.GetConnectionString("SqlServer")
            ?? configuration["SQL_SERVER_CONNECTION_STRING"];

        var useInMemorySqlite = configuration.GetValue<bool>("Testing:UseSqlite");

        if (!useInMemorySqlite)
        {
            if (string.IsNullOrWhiteSpace(connectionString))
            {
                throw new InvalidOperationException(
                    "SQL Server connection string is missing. Configure ConnectionStrings:SqlServer or SQL_SERVER_CONNECTION_STRING.");
            }

            services.AddDbContext<PlatformDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(typeof(PlatformDbContext).Assembly.FullName);
                    sql.EnableRetryOnFailure(maxRetryCount: 3, maxRetryDelay: TimeSpan.FromSeconds(5), errorNumbersToAdd: null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            var enableHangfire = configuration.GetValue("Hangfire:Enabled", defaultValue: true);
            if (enableHangfire)
            {
                services.AddHangfire(cfg => cfg
                    .SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
                    .UseSimpleAssemblyNameTypeSerializer()
                    .UseRecommendedSerializerSettings()
                    .UseSqlServerStorage(connectionString, new SqlServerStorageOptions
                    {
                        SchemaName = "hangfire",
                        CommandBatchMaxTimeout = TimeSpan.FromMinutes(5),
                        SlidingInvisibilityTimeout = TimeSpan.FromMinutes(5),
                        QueuePollInterval = TimeSpan.FromSeconds(15),
                        UseRecommendedIsolationLevel = true,
                        DisableGlobalLocks = true
                    }));

                services.AddHangfireServer();
            }
        }

        services.AddScoped<IAuditWriter, AuditWriter>();
        services.AddScoped<IOutboxPublisher, OutboxPublisher>();

        services.AddHealthChecks()
            .AddDbContextCheck<PlatformDbContext>(name: "sqlserver", tags: ["ready"]);

        return services;
    }
}

using Hangfire;
using Hangfire.SqlServer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.AspNetCore.DataProtection;
using Platform.Infrastructure.Email;
using Platform.Infrastructure.Outbox;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Infrastructure.Pricing.GeoIp;
using Platform.Infrastructure.Pricing.Services;
using Platform.Infrastructure.Pricing.Validation;
using Platform.Infrastructure.Security;
using Platform.Infrastructure.Services;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Pricing;

namespace Platform.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddPlatformInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<IDateTimeProvider, SystemDateTimeProvider>();

        services.AddScoped<TenantContext>();
        services.AddScoped<ITenantContext>(sp => sp.GetRequiredService<TenantContext>());

        services.AddMemoryCache();
        // Redis means that more than one API process may run, and they do not tell each other what changed.
        var severalProcesses = !string.IsNullOrWhiteSpace(configuration["REDIS_CONNECTION_STRING"] ?? configuration.GetConnectionString("Redis"));
        services.AddSingleton(new AccessCache(TimeSpan.FromSeconds(configuration.GetValue(AccessCache.SecondsSetting, severalProcesses ? 15 : 120))));
        services.Configure<GeoIpOptions>(configuration.GetSection(GeoIpOptions.SectionName));
        services.AddHttpClient(HttpGeoIpResolver.HttpClientName);
        services.AddScoped<UserLocationContext>();
        services.AddScoped<IUserLocationContext>(sp => sp.GetRequiredService<UserLocationContext>());
        services.AddSingleton<IGeoIpResolver, HttpGeoIpResolver>();
        services.AddSingleton<PricingCacheVersion>();
        services.AddScoped<IPricingService, PricingService>();
        services.AddScoped<FluentValidation.IValidator<UpsertPlanPriceRequest>, UpsertPlanPriceRequestValidator>();
        services.AddScoped<FluentValidation.IValidator<CheckoutQuoteRequest>, CheckoutQuoteRequestValidator>();

        services.AddScoped<TenantSessionContextInterceptor>();
        services.AddScoped<AuditAndSoftDeleteInterceptor>();

        var connectionString = configuration.GetSqlServerConnectionString();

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
        services.AddScoped<ISystemInfoService, SystemInfoService>();

        AddDataProtectionKeys(services, configuration, environment);
        services.AddSingleton<ISecretProtector, SecretProtector>();
        AddEmail(services, configuration, environment);

        services.Configure<OutboxOptions>(configuration.GetSection(OutboxOptions.SectionName));
        services.AddSingleton<OutboxDispatcher>();
        services.AddScoped<OutboxCleaner>();
        if (configuration.GetValue("Outbox:Enabled", defaultValue: !useInMemorySqlite))
        {
            services.AddHostedService<OutboxDispatcherWorker>();
            services.AddHostedService<OutboxCleanerWorker>();
        }

        services.AddHealthChecks()
            .AddDbContextCheck<PlatformDbContext>(name: "sqlserver", tags: ["ready"]);

        return services;
    }

    /// <summary>The flat environment variable wins, so a deployment can override appsettings.</summary>
    public static string? GetSqlServerConnectionString(this IConfiguration configuration)
        => configuration["SQL_SERVER_CONNECTION_STRING"] ?? configuration.GetConnectionString("SqlServer");

    private static void AddDataProtectionKeys(IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        var dataProtection = services.AddDataProtection().SetApplicationName("YallaBroker");
        var keysPath = configuration["DATA_PROTECTION_KEYS_PATH"];
        if (!string.IsNullOrWhiteSpace(keysPath))
        {
            dataProtection.PersistKeysToFileSystem(new DirectoryInfo(keysPath));
        }
        else if (!environment.IsDevelopment())
        {
            // Container-local keys vanish on redeploy, which would lock every MFA user out for good.
            throw new InvalidOperationException("DATA_PROTECTION_KEYS_PATH must point to durable, shared storage outside Development.");
        }
    }

    private static void AddEmail(IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        var options = EmailOptions.FromConfiguration(configuration);
        services.AddSingleton(options);

        var baseUrl = configuration["WEB_APP_BASE_URL"];
        // A trial on a host that cannot send mail may ask, by name, for emails to be saved as files instead.
        var keepAsFiles = !environment.IsProduction()
            && string.Equals(configuration["EMAIL_PROVIDER"], "File", StringComparison.OrdinalIgnoreCase);
        if (!environment.IsDevelopment()
            && (string.IsNullOrWhiteSpace(baseUrl) || (options.SmtpHost is null && !keepAsFiles)))
        {
            throw new InvalidOperationException("SMTP_HOST and WEB_APP_BASE_URL must be configured outside Development.");
        }

        services.AddSingleton(new WebAppLinks(baseUrl ?? "http://localhost:5173"));
        if (options.SmtpHost is null)
        {
            services.AddSingleton<IEmailSender, FileEmailSender>();
        }
        else
        {
            services.AddSingleton<IEmailSender, SmtpEmailSender>();
        }
    }
}

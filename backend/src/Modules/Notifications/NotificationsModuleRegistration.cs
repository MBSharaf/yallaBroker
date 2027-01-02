using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Notifications.Application;
using Platform.Modules.Notifications.Endpoints;
using Platform.Modules.Notifications.Persistence;
using Platform.Modules.Notifications.Push;
using Platform.Modules.Notifications.Realtime;
using Platform.Shared.Contracts;
using StackExchange.Redis;

namespace Platform.Modules.Notifications;

public static class NotificationsModuleRegistration
{
    public static IServiceCollection AddNotificationsModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var useSqlite = configuration.GetValue<bool>("Testing:UseSqlite");
        if (!useSqlite)
        {
            var connectionString = configuration.GetSqlServerConnectionString();
            if (string.IsNullOrWhiteSpace(connectionString))
            {
                throw new InvalidOperationException("SQL Server connection string is missing for NotificationsDbContext.");
            }

            services.AddDbContext<NotificationsDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(typeof(NotificationsDbContext).Assembly.FullName);
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", "ntf");
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        }

        // SignalR + Optional Redis Backplane when REDIS_CONNECTION_STRING / ConnectionStrings:Redis is configured
        var signalR = services.AddSignalR();
        var redisConnectionString = configuration["REDIS_CONNECTION_STRING"] ?? configuration.GetConnectionString("Redis");
        if (!useSqlite && !string.IsNullOrWhiteSpace(redisConnectionString))
        {
            signalR.AddStackExchangeRedis(redisConnectionString, options =>
            {
                options.Configuration.ChannelPrefix = RedisChannel.Literal("yallabroker:signalr:");
                options.Configuration.AbortOnConnectFail = false;
            });
        }

        services.Configure<PushNotificationOptions>(configuration.GetSection(PushNotificationOptions.SectionName));
        services.AddHttpClient(ExpoPushClient.HttpClientName, client =>
        {
            client.Timeout = TimeSpan.FromSeconds(10);
        });
        services.AddSingleton<ExpoPushClient>();
        services.AddSingleton(_ => new PushReceiptQueue());
        services.AddScoped<IPushTokenCleaner, PushTokenCleaner>();
        services.AddScoped<IPushNotificationSender, ExpoPushNotificationSender>();
        services.AddScoped<PushReceiptChecker>();
        services.AddHostedService<PushReceiptWorker>();
        services.AddScoped<IRealtimeNotificationPusher, SignalRNotificationPusher>();

        services.AddScoped<INotificationFollowService, NotificationFollowService>();
        services.AddScoped<INotificationsBrokerageReader, NotificationsBrokerageReader>();
        services.AddScoped<NotificationInboxService>();
        services.AddScoped<INotificationInboxService>(sp => sp.GetRequiredService<NotificationInboxService>());
        services.AddScoped<IPushDeviceRevoker>(sp => sp.GetRequiredService<NotificationInboxService>());
        services.AddScoped<INotificationDispatchEngine, NotificationDispatchEngine>();
        services.AddScoped<ICatalogNotificationFanOutService, CatalogNotificationFanOutService>();
        services.AddScoped<ISponsoredBoostPushService, SponsoredBoostPushService>();
        services.AddScoped<IAnnouncementBroadcastBridge, AnnouncementBroadcastBridge>();

        // Outbox handlers (multiple modules can now subscribe to the same event cleanly)
        services.AddScoped<IOutboxEventHandler, CatalogProjectUpdatedOutboxHandler>();
        services.AddScoped<IOutboxEventHandler, CompanyApprovalNotificationHandler>();
        services.AddScoped<IOutboxEventHandler, EmployeeLifecyclePushRevocationHandler>();
        services.AddScoped<IOutboxEventHandler, CompanySuspensionPushHandler>();
        services.AddScoped<IOutboxEventHandler, ChatNotificationOutboxHandler>();
        services.AddScoped<IOutboxEventHandler, CrmNotificationOutboxHandler>();
        services.AddScoped<IOutboxEventHandler, CommissionNotificationOutboxHandler>();
        services.AddScoped<IOutboxEventHandler, SupportReplyNotificationHandler>();
        services.AddScoped<IOutboxEventHandler, PlatformTeamAlertHandler>();
        services.AddScoped<IOutboxEventHandler, CompanyOwnerNoticeHandler>();
        services.AddScoped<LaunchBoostAudience>();
        services.AddScoped<IOutboxEventHandler, LaunchBoostHandler>();

        // Explicit FluentValidation registrations (zero reflection overhead)
        services.AddScoped<IValidator<RegisterPushDeviceRequest>, RegisterPushDeviceRequestValidator>();
        services.AddScoped<IValidator<UpdateNotificationPreferencesRequest>, UpdateNotificationPreferencesRequestValidator>();
        services.AddScoped<IValidator<DispatchSponsoredBoostRequest>, DispatchSponsoredBoostRequestValidator>();
        services.AddScoped<IValidator<UpdateAntiSpamLimitRequest>, UpdateAntiSpamLimitRequestValidator>();

        return services;
    }

    public static RouteGroupBuilder MapNotificationsEndpoints(this RouteGroupBuilder v1Group)
    {
        v1Group.MapNotificationsModuleEndpoints();
        return v1Group;
    }

    public static IEndpointRouteBuilder MapNotificationsHub(this IEndpointRouteBuilder app)
    {
        // A person who was signed out or deactivated stops receiving when the access token ends.
        app.MapHub<NotificationsHub>(NotificationsHub.Route, options => options.CloseOnAuthenticationExpiration = true);
        return app;
    }
}

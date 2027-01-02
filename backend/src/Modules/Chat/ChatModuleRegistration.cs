using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Chat.Application;
using Platform.Modules.Chat.Endpoints;
using Platform.Modules.Chat.Persistence;
using Platform.Modules.Chat.Realtime;
using Platform.Shared.Contracts;
using Platform.Shared.Security;

namespace Platform.Modules.Chat;

public static class ChatModuleRegistration
{
    public static IServiceCollection AddChatModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var useSqlite = configuration.GetValue<bool>("Testing:UseSqlite");
        if (!useSqlite)
        {
            var connectionString = configuration.GetSqlServerConnectionString();
            if (string.IsNullOrWhiteSpace(connectionString))
            {
                throw new InvalidOperationException("SQL Server connection string is missing for ChatDbContext.");
            }

            services.AddDbContext<ChatDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(typeof(ChatDbContext).Assembly.FullName);
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", "cht");
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        }

        services.AddHttpClient(OutboundWebhookDispatcher.HttpClientName, client =>
        {
            client.Timeout = TimeSpan.FromSeconds(45);
        }).ConfigurePrimaryHttpMessageHandler(sp =>
            PublicAddressGuard.CreateHandler(allowLoopback: sp.GetRequiredService<IHostEnvironment>().IsDevelopment()));

        services.AddSingleton<IWebhookSignatureService, WebhookSignatureService>();
        services.AddSingleton<ChatListUpdates>();
        services.AddScoped<IChatRealtimeBroadcaster, SignalRChatBroadcaster>();
        services.AddScoped<IChatMetricsReader, ChatMetricsReader>();
        services.AddScoped<IChatReportReader, ChatReportReader>();
        services.AddScoped<IChatAdminBridge, ChatAdminBridge>();
        services.AddScoped<IAiAgentAuthenticator, AiAgentAuthenticator>();
        services.AddScoped<IChatAttachmentService, ChatAttachmentService>();
        services.AddScoped<IAiInventoryGatewayService, AiInventoryGatewayService>();
        services.AddScoped<IInboundAiWebhookService, InboundAiWebhookService>();
        services.AddScoped<IMockAiSandboxService, MockAiSandboxService>();
        services.AddScoped<IOutboundWebhookDispatcher, OutboundWebhookDispatcher>();
        services.Configure<WebhookDeliveryOptions>(configuration.GetSection(WebhookDeliveryOptions.SectionName));
        services.AddSingleton<WebhookDeliveryPump>();
        if (configuration.GetValue($"{WebhookDeliveryOptions.SectionName}:Enabled", defaultValue: !useSqlite))
        {
            services.AddHostedService<WebhookDeliveryWorker>();
        }

        services.AddScoped<IAiAgentConfigService, AiAgentConfigService>();
        services.AddScoped<IChatConversationService, ChatConversationService>();

        // Explicit FluentValidation registrations
        services.AddScoped<IValidator<StartConversationRequest>, StartConversationRequestValidator>();
        services.AddScoped<IValidator<SendChatMessageRequest>, SendChatMessageRequestValidator>();
        services.AddScoped<IValidator<PrepareChatAttachmentRequest>, PrepareChatAttachmentRequestValidator>();
        services.AddScoped<IValidator<UpdateAiAgentConfigRequest>, UpdateAiAgentConfigRequestValidator>();
        services.AddScoped<IValidator<RateConversationRequest>, RateConversationRequestValidator>();
        services.AddScoped<IValidator<EscalateConversationRequest>, EscalateConversationRequestValidator>();
        services.AddScoped<IValidator<HandbackConversationRequest>, HandbackConversationRequestValidator>();

        return services;
    }

    public static RouteGroupBuilder MapChatEndpoints(this RouteGroupBuilder v1Group)
    {
        v1Group.MapChatModuleEndpoints();
        return v1Group;
    }

    public static IEndpointRouteBuilder MapChatHub(this IEndpointRouteBuilder app)
    {
        // A person who was signed out or deactivated stops receiving when the access token ends.
        app.MapHub<ChatHub>(ChatHub.Route, options => options.CloseOnAuthenticationExpiration = true);
        return app;
    }
}

using FluentValidation;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.PlatformAdmin.Application;
using Platform.Modules.PlatformAdmin.Endpoints;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.PlatformAdmin;

public static class PlatformAdminModuleRegistration
{
    public static IServiceCollection AddPlatformAdminModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var useSqlite = configuration.GetValue<bool>("Testing:UseSqlite");
        if (!useSqlite)
        {
            var connectionString = configuration.GetSqlServerConnectionString();
            if (string.IsNullOrWhiteSpace(connectionString))
            {
                throw new InvalidOperationException("SQL Server connection string is missing for PlatformAdminDbContext.");
            }

            services.AddDbContext<PlatformAdminDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(typeof(PlatformAdminDbContext).Assembly.FullName);
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", PlatformAdminDbContext.Schema);
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        }

        services.AddSingleton<PlatformAdminRoleCacheVersion>();
        services.AddScoped<PlatformAdminRoleService>();
        services.AddScoped<IPlatformAdminRoleService>(sp => sp.GetRequiredService<PlatformAdminRoleService>());
        services.AddScoped<IPlatformAdminRolePermissionResolver>(sp => sp.GetRequiredService<PlatformAdminRoleService>());
        services.AddScoped<IPlatformStaffService, PlatformStaffService>();
        services.AddScoped<IPlatformContentModerationService, PlatformContentModerationService>();
        services.AddScoped<IPlatformAnalyticsService, PlatformAnalyticsService>();
        services.AddScoped<IPlatformSystemMonitoringService, PlatformSystemMonitoringService>();

        services.AddScoped<ISupportTicketService, SupportTicketService>();
        services.AddScoped<ISupportQueueService, SupportQueueService>();
        services.AddScoped<IContactMessageService, ContactMessageService>();
        services.AddScoped<IContactRequestService, ContactRequestService>();
        services.AddScoped<ICompanyNoteService, CompanyNoteService>();
        services.AddScoped<IValidator<WriteCompanyNoteRequest>, WriteCompanyNoteValidator>();
        services.AddSingleton<AnnouncementSignal>();
        services.AddScoped<AnnouncementSender>();
        if (configuration.GetValue("Announcements:WorkerEnabled", defaultValue: true))
        {
            services.AddHostedService<AnnouncementWorker>();
        }

        services.AddScoped<IOutboxEventHandler, ContactMessageEmailHandler>();

        // Explicit FluentValidation registrations (zero reflection scanning overhead)
        services.AddScoped<IValidator<SendContactMessageRequest>, SendContactMessageRequestValidator>();
        services.AddScoped<IValidator<OpenSupportTicketRequest>, OpenSupportTicketRequestValidator>();
        services.AddScoped<IValidator<SendSupportMessageRequest>, SendSupportMessageRequestValidator>();
        services.AddScoped<IValidator<ModerateRemovePostRequest>, ModerateRemovePostRequestValidator>();
        services.AddScoped<IValidator<SavePlatformAnnouncementRequest>, SavePlatformAnnouncementRequestValidator>();
        services.AddScoped<IValidator<SavePlatformAdminRoleRequest>, SavePlatformAdminRoleRequestValidator>();
        services.AddScoped<IValidator<CreatePlatformAdminRequest>, CreatePlatformAdminRequestValidator>();
        services.AddScoped<IValidator<UpdatePlatformAdminRoleRequest>, UpdatePlatformAdminRoleRequestValidator>();
        services.AddScoped<IValidator<UpdatePlatformSettingRequest>, UpdatePlatformSettingRequestValidator>();

        return services;
    }

    public static RouteGroupBuilder MapPlatformAdminEndpoints(this RouteGroupBuilder v1Group)
    {
        v1Group.MapPlatformAdminModuleEndpoints();
        return v1Group;
    }
}

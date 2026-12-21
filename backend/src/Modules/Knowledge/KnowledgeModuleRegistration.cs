using FluentValidation;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Knowledge.Application;
using Platform.Modules.Knowledge.Endpoints;
using Platform.Modules.Knowledge.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.Knowledge;

public static class KnowledgeModuleRegistration
{
    public static IServiceCollection AddKnowledgeModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var useSqlite = configuration.GetValue<bool>("Testing:UseSqlite");
        if (!useSqlite)
        {
            var connectionString = configuration.GetSqlServerConnectionString();
            if (string.IsNullOrWhiteSpace(connectionString))
            {
                throw new InvalidOperationException("SQL Server connection string is missing for KnowledgeDbContext.");
            }

            services.AddDbContext<KnowledgeDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(typeof(KnowledgeDbContext).Assembly.FullName);
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", KnowledgeDbContext.Schema);
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        }

        services.AddScoped<IWhatsAppAnalyticsRecorder, WhatsAppAnalyticsRecorder>();
        services.AddScoped<IKnowledgeCenterService, KnowledgeCenterService>();
        services.AddScoped<IAiKnowledgeGatewayService, AiKnowledgeGatewayService>();
        services.AddScoped<IEnterpriseReportsService, EnterpriseReportsService>();

        // Explicit FluentValidation registrations
        services.AddScoped<IValidator<CreateKnowledgeDocumentRequest>, CreateKnowledgeDocumentRequestValidator>();
        services.AddScoped<IValidator<UpdateKnowledgeDocumentRequest>, UpdateKnowledgeDocumentRequestValidator>();
        services.AddScoped<IValidator<SetKnowledgeStatusRequest>, SetKnowledgeStatusRequestValidator>();
        services.AddScoped<IValidator<PrepareKnowledgeVersionUploadRequest>, PrepareKnowledgeVersionUploadRequestValidator>();
        services.AddScoped<IValidator<CreateKnowledgeTextRevisionRequest>, CreateKnowledgeTextRevisionRequestValidator>();

        return services;
    }

    public static RouteGroupBuilder MapKnowledgeEndpoints(this RouteGroupBuilder v1Group)
    {
        v1Group.MapKnowledgeModuleEndpoints();
        return v1Group;
    }
}

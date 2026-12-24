using FluentValidation;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Commissions.Application;
using Platform.Modules.Commissions.Endpoints;
using Platform.Modules.Commissions.Persistence;

namespace Platform.Modules.Commissions;

public static class CommissionsModuleRegistration
{
    public static IServiceCollection AddCommissionsModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var useSqlite = configuration.GetValue<bool>("Testing:UseSqlite");
        if (!useSqlite)
        {
            var connectionString = configuration.GetSqlServerConnectionString();
            if (string.IsNullOrWhiteSpace(connectionString))
            {
                throw new InvalidOperationException("SQL Server connection string is missing for CommissionsDbContext.");
            }

            services.AddDbContext<CommissionsDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(typeof(CommissionsDbContext).Assembly.FullName);
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", "com");
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        }

        services.AddScoped<CommissionPlanService>();
        services.AddScoped<ICommissionPlanService>(sp => sp.GetRequiredService<CommissionPlanService>());
        services.AddScoped<CommissionRecordService>();
        services.AddScoped<ICommissionRecordService>(sp => sp.GetRequiredService<CommissionRecordService>());
        services.AddScoped<Platform.Shared.Contracts.IUnitCommissionReader, UnitCommissionReader>();
        services.AddScoped<ICommissionObjectionService, CommissionObjectionService>();
        services.AddScoped<IValidator<ObjectionTextRequest>, ObjectionTextValidator>();
        services.AddScoped<Platform.Shared.Contracts.ICommissionReportReader, CommissionReportReader>();

        // Explicit FluentValidation registrations (zero reflection scanning overhead)
        services.AddScoped<IValidator<CreateCommissionPlanRequest>, CreateCommissionPlanRequestValidator>();
        services.AddScoped<IValidator<UpdateCommissionPlanRequest>, UpdateCommissionPlanRequestValidator>();
        services.AddScoped<IValidator<CreateCommissionRuleRequest>, CreateCommissionRuleRequestValidator>();
        services.AddScoped<IValidator<UpdateCommissionRuleRequest>, UpdateCommissionRuleRequestValidator>();
        services.AddScoped<IValidator<PreviewCommissionRequest>, PreviewCommissionRequestValidator>();
        services.AddScoped<IValidator<CreateCommissionRecordRequest>, CreateCommissionRecordRequestValidator>();
        services.AddScoped<IValidator<UpdateCommissionRecordRequest>, UpdateCommissionRecordRequestValidator>();
        services.AddScoped<IValidator<TransitionCommissionStatusRequest>, TransitionCommissionStatusRequestValidator>();
        services.AddScoped<IValidator<RecordCommissionPaymentRequest>, RecordCommissionPaymentRequestValidator>();

        return services;
    }

    public static RouteGroupBuilder MapCommissionsEndpoints(this RouteGroupBuilder v1Group)
    {
        v1Group.MapCommissionsModuleEndpoints();
        return v1Group;
    }
}

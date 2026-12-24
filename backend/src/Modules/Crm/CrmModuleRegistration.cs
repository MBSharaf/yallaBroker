using FluentValidation;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Crm.Application;
using Platform.Modules.Crm.Endpoints;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.Crm;

public static class CrmModuleRegistration
{
    public static IServiceCollection AddCrmModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var useSqlite = configuration.GetValue<bool>("Testing:UseSqlite");
        if (!useSqlite)
        {
            var connectionString = configuration.GetSqlServerConnectionString();
            if (string.IsNullOrWhiteSpace(connectionString))
            {
                throw new InvalidOperationException("SQL Server connection string is missing for CrmDbContext.");
            }

            services.AddDbContext<CrmDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(typeof(CrmDbContext).Assembly.FullName);
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", "crm");
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        }

        services.AddScoped<ICrmMetricsReader, CrmMetricsReader>();
        services.AddScoped<ICrmReportReader, CrmReportReader>();
        services.AddScoped<ICrmPlatformMetricsReader, CrmPlatformMetricsReader>();
        services.AddScoped<ICrmDealCommissionReader, CrmDealCommissionReader>();
        services.AddScoped<ICrmInterestReader, CrmInterestReader>();
        services.AddScoped<ClientProtectionService>();
        services.AddScoped<BrokerScope>();
        services.AddScoped<UnitHoldLocks>();
        services.AddScoped<IClientControlService, ClientControlService>();
        services.AddScoped<IFollowUpService, FollowUpService>();
        services.AddScoped<IUnitHoldService, UnitHoldService>();
        services.AddScoped<ISalesTargetService, SalesTargetService>();
        services.AddScoped<IValidator<SaveSalesTargetRequest>, SaveSalesTargetValidator>();
        services.AddScoped<LeadExport>();
        services.AddScoped<CrmReminders>();
        if (configuration.GetValue("ClientReminders:WorkerEnabled", defaultValue: true))
        {
            services.AddHostedService<CrmRemindersWorker>();
        }

        services.AddScoped<LeadService>();
        services.AddScoped<ILeadService>(sp => sp.GetRequiredService<LeadService>());
        services.AddScoped<IDealService, DealService>();
        services.AddScoped<DealUnitLock>();
        services.AddScoped<IDealOfferService, DealOfferService>();
        services.AddScoped<IValidator<OfferDealRequest>, OfferDealRequestValidator>();

        // Explicit FluentValidation registrations
        services.AddScoped<IValidator<RegisterLeadRequest>, RegisterLeadRequestValidator>();
        services.AddScoped<IValidator<UpdateLeadByBrokerRequest>, UpdateLeadByBrokerRequestValidator>();
        services.AddScoped<IValidator<UpdateLeadByDeveloperRequest>, UpdateLeadByDeveloperRequestValidator>();
        services.AddScoped<IValidator<ReviewLeadRequest>, ReviewLeadRequestValidator>();
        services.AddScoped<IValidator<AssignEmployeeRequest>, AssignEmployeeRequestValidator>();
        services.AddScoped<IValidator<AddCrmNoteRequest>, AddCrmNoteRequestValidator>();
        services.AddScoped<IValidator<ConvertLeadToDealRequest>, ConvertLeadToDealRequestValidator>();
        services.AddScoped<IValidator<CreateDealRequest>, CreateDealRequestValidator>();
        services.AddScoped<IValidator<UpdateDealRequest>, UpdateDealRequestValidator>();
        services.AddScoped<IValidator<TransitionDealStatusRequest>, TransitionDealStatusRequestValidator>();
        services.AddScoped<IValidator<PrepareDealDocumentRequest>, PrepareDealDocumentRequestValidator>();

        services.AddScoped<IValidator<ClientRulesDto>, ClientRulesValidator>();
        services.AddScoped<IValidator<MoveClientsRequest>, MoveClientsRequestValidator>();
        services.AddScoped<IValidator<PlanFollowUpRequest>, PlanFollowUpRequestValidator>();
        services.AddScoped<IValidator<RequestUnitHoldRequest>, RequestUnitHoldValidator>();
        services.AddScoped<IValidator<DecideUnitHoldRequest>, DecideUnitHoldValidator>();

        return services;
    }

    public static RouteGroupBuilder MapCrmEndpoints(this RouteGroupBuilder v1Group)
    {
        v1Group.MapCrmModuleEndpoints();
        v1Group.MapClientControlEndpoints();
        return v1Group;
    }
}

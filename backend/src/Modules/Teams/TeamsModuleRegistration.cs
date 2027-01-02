using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Infrastructure.Security;
using Platform.Modules.Teams.Application;
using Platform.Modules.Teams.Endpoints;
using Platform.Modules.Teams.Persistence;
using Platform.Modules.Teams.Security;
using Platform.Shared.Contracts;

namespace Platform.Modules.Teams;

public static class TeamsModuleRegistration
{
    public static IServiceCollection AddTeamsModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var useSqlite = configuration.GetValue<bool>("Testing:UseSqlite");
        if (!useSqlite)
        {
            var connectionString = configuration.GetSqlServerConnectionString();

            if (string.IsNullOrWhiteSpace(connectionString))
            {
                throw new InvalidOperationException("SQL Server connection string is missing for TeamsDbContext.");
            }

            services.AddDbContext<TeamsDbContext>((sp, options) =>
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(typeof(TeamsDbContext).Assembly.FullName);
                    sql.MigrationsHistoryTable("__EFMigrationsHistory", "tms");
                    sql.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                });
                options.AddInterceptors(
                    sp.GetRequiredService<TenantSessionContextInterceptor>(),
                    sp.GetRequiredService<AuditAndSoftDeleteInterceptor>(),
                    PermissionEvaluator.CreateInvalidator(sp.GetRequiredService<AccessCache>()));
            });
        }

        services.AddScoped<ICompanyWorkspaceProvisioner, CompanyWorkspaceProvisioner>();
        services.AddScoped<IPermissionEvaluator, PermissionEvaluator>();
        services.AddScoped<ITeamManagementService, TeamManagementService>();
        services.AddScoped<ICompanyLogService, CompanyLogService>();
        services.AddScoped<IRoleBuilderService, RoleAndPermissionBuilderService>();
        services.AddScoped<IBrokerageTeamScopeReader, BrokerageTeamScopeReader>();
        services.AddScoped<IDeveloperSupportAudienceReader, DeveloperSupportAudienceReader>();
        services.AddScoped<ICompanySeatCounter, CompanySeatCounter>();
        services.AddScoped<ICrmAudienceReader, CrmAudienceReader>();

        services.AddScoped<IOutboxEventHandler, InvitationEmailHandler>();

        services.AddSingleton<IAuthorizationPolicyProvider, PermissionPolicyProvider>();
        services.AddScoped<IAuthorizationHandler, PermissionAuthorizationHandler>();

        services.AddValidatorsFromAssemblyContaining<SendInvitationRequestValidator>();
        return services;
    }

    public static RouteGroupBuilder MapTeamsEndpoints(this RouteGroupBuilder v1Group)
    {
        v1Group.MapTeamsModuleEndpoints();
        return v1Group;
    }
}

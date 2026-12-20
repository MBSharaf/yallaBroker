using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;

namespace Platform.Api.Startup;

internal static class DatabaseStartup
{
    /// <summary>
    /// Migrates when Database:MigrateOnStartup is on (Development; production migrates in its own step),
    /// then creates the first Super Admin if PLATFORM_ADMIN_EMAIL and PLATFORM_ADMIN_PASSWORD are set.
    /// </summary>
    public static async Task PrepareDatabaseAsync(this WebApplication app)
    {
        await using var scope = app.Services.CreateAsyncScope();
        var services = scope.ServiceProvider;
        services.GetRequiredService<TenantContext>().SetSystemWorkerContext("startup");

        if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup") && !app.Configuration.GetValue<bool>("Testing:UseSqlite"))
        {
            // Foundation first: the module migrations build on its schemas.
            await services.GetRequiredService<PlatformDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<IdentityDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<TeamsDbContext>().Database.MigrateAsync();
        }

        var email = app.Configuration["PLATFORM_ADMIN_EMAIL"];
        var password = app.Configuration["PLATFORM_ADMIN_PASSWORD"];
        if (!string.IsNullOrWhiteSpace(email) && !string.IsNullOrWhiteSpace(password)
            && await services.GetRequiredService<FirstPlatformAdmin>().EnsureAsync(email, password))
        {
            app.Logger.LogInformation("Created the first platform administrator {Email}", email);
        }
    }
}

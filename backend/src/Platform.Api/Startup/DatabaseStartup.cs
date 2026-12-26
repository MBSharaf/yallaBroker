using Hangfire;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Billing.Application;
using Platform.Modules.Billing.Persistence;
using Platform.Modules.Brokerage.Persistence;
using Platform.Modules.Catalog.Application;
using Platform.Modules.Catalog.Persistence;
using Platform.Modules.Chat.Application;
using Platform.Modules.Chat.Persistence;
using Platform.Modules.Commissions.Persistence;
using Platform.Modules.Crm.Persistence;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Knowledge.Persistence;
using Platform.Modules.Marketplace.Application;
using Platform.Modules.Marketplace.Persistence;
using Platform.Modules.Notifications.Persistence;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Api.Startup;

internal static class DatabaseStartup
{
    /// <summary>Prepare the database, then exit without serving requests.</summary>
    public const string MigrateOnlyArgument = "--migrate-only";

    /// <summary>
    /// Migrates when Database:MigrateOnStartup is on (Development; production migrates in its own step),
    /// ensures the object storage bucket exists, registers Hangfire recurring jobs,
    /// then creates the first Super Admin if PLATFORM_ADMIN_EMAIL and PLATFORM_ADMIN_PASSWORD are set.
    /// </summary>
    public static async Task PrepareDatabaseAsync(this WebApplication app)
    {
        await using var scope = app.Services.CreateAsyncScope();
        var services = scope.ServiceProvider;
        services.GetRequiredService<TenantContext>().SetSystemWorkerContext("startup");

        var useSqlite = app.Configuration.GetValue<bool>("Testing:UseSqlite");
        if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup") && !useSqlite)
        {
            // Foundation first: the module migrations build on its schemas.
            await services.GetRequiredService<PlatformDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<IdentityDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<TeamsDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<CatalogDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<MarketplaceDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<NotificationsDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<BrokerageDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<ChatDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<CrmDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<CommissionsDbContext>().Database.MigrateAsync();
            await services.GetRequiredService<KnowledgeDbContext>().Database.MigrateAsync();
            var adminDb = services.GetRequiredService<PlatformAdminDbContext>();
            await adminDb.Database.MigrateAsync();
            await PlatformAdminSeeder.SeedDefaultRolesAsync(adminDb);
            var billingDb = services.GetRequiredService<BillingDbContext>();
            await billingDb.Database.MigrateAsync();
            await BillingCatalogSeeder.SeedAsync(billingDb);
        }

        if (services.GetService<IObjectStorage>() is { } storage)
        {
            try
            {
                await storage.EnsureBucketExistsAsync();
            }
            catch (Exception ex)
            {
                app.Logger.LogWarning(ex, "Could not verify object storage bucket on startup; will retry on upload");
            }
        }

        if (!useSqlite && app.Configuration.GetValue("Hangfire:Enabled", defaultValue: true)
            && services.GetService<IRecurringJobManager>() is { } recurring)
        {
            recurring.AddOrUpdate<EarlyAccessReleaser>(
                "catalog-release-early-access",
                releaser => releaser.ReleaseDueAsync(CancellationToken.None),
                Cron.Minutely);
            recurring.AddOrUpdate<ISponsoredSlotService>(
                "marketplace-expire-sponsored-campaigns",
                svc => svc.ExpireDueCampaignsAsync(CancellationToken.None),
                Cron.Minutely);
            recurring.AddOrUpdate<IBillingFulfillmentService>(
                "billing-maintenance",
                svc => svc.RunMaintenanceAsync(CancellationToken.None),
                Cron.Minutely);
            recurring.AddOrUpdate<IBillingNoticeService>(
                "billing-notices",
                svc => svc.SendDueAsync(CancellationToken.None),
                "*/15 * * * *");
            recurring.AddOrUpdate<IOutboundWebhookDispatcher>(
                "chat-process-webhook-retries",
                svc => svc.ProcessDueRetriesAsync(CancellationToken.None),
                Cron.Minutely);
        }

        var email = app.Configuration["PLATFORM_ADMIN_EMAIL"];
        var password = app.Configuration["PLATFORM_ADMIN_PASSWORD"];
        if (!string.IsNullOrWhiteSpace(email) && !string.IsNullOrWhiteSpace(password)
            && await services.GetRequiredService<FirstPlatformAdmin>().EnsureAsync(email, password))
        {
            app.Logger.LogInformation("Created the first platform administrator {Email}", email);
        }

        if (app.Environment.IsDevelopment() && app.Configuration.GetValue<bool>("DEMO_SEED"))
        {
            await DevelopmentDemoSeeder.SeedAsync(services, app.Logger);
        }
    }
}

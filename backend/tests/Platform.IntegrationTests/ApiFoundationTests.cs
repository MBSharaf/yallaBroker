using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Outbox;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Billing.Persistence;
using Platform.Modules.Brokerage.Persistence;
using Platform.Modules.Catalog.Persistence;
using Platform.Modules.Chat.Persistence;
using Platform.Modules.Commissions.Persistence;
using Platform.Modules.Billing.Domain;
using Platform.Shared.Abstractions;
using Platform.Modules.Crm.Persistence;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Modules.Knowledge.Persistence;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Modules.Notifications.Persistence;
using Platform.Modules.Notifications.Push;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Contracts;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>
/// The whole API over a real SQL Server, migrations and RLS included.
/// </summary>
public class FoundationWebApplicationFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly SqlServerTestDatabase _sqlServer = new();
    private readonly string _storageFolder = Path.Combine(Path.GetTempPath(), $"yb-test-{Guid.NewGuid():N}");

    public const string TestSigningKey = "TestOnly_Deterministic_JwtSigningKey_AtLeast64CharactersLong_2026!!";

    public const string ContactInbox = "contact.inbox@example.com";

    public RecordingEmailSender Emails { get; } = new();
    public RecordingPushSender Pushes { get; } = new();

    protected virtual int CredentialsPerMinute => 10_000;

    /// <summary>Off, so that a test about something else signs in as an admin with one step.</summary>
    protected virtual bool RequireAdminMfa => false;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("Outbox:Enabled", "false");
        builder.UseSetting("EarlyAccess:WorkerEnabled", "false");
        builder.UseSetting("ClientReminders:WorkerEnabled", "false");
        builder.UseSetting("Drawings:WorkerEnabled", "false");
        builder.UseSetting("Announcements:WorkerEnabled", "false");
        builder.UseSetting("Hangfire:Enabled", "false");
        builder.UseSetting("JWT_SIGNING_KEY", TestSigningKey);
        builder.UseSetting("Auth:RequireHttpsCookies", "false");
        builder.UseSetting("Auth:RequireAdminMfa", RequireAdminMfa ? "true" : "false");
        builder.UseSetting("Auth:LocalStorageFolder", _storageFolder);
        builder.UseSetting("CONTACT_EMAIL", ContactInbox);
        builder.UseSetting("RateLimiting:DefaultPerMinute", "10000");
        builder.UseSetting("RateLimiting:CredentialsPerMinute", CredentialsPerMinute.ToString(CultureInfo.InvariantCulture));
        builder.UseSetting("SQL_SERVER_CONNECTION_STRING", _sqlServer.ConnectionString);

        builder.ConfigureServices(services =>
        {
            services.AddSingleton<IEmailSender>(Emails);
            services.AddSingleton<IPushNotificationSender>(Pushes);
        });
    }

    /// <summary>Gives a company a paid plan, for tests that need more than the default limits.</summary>
    public async Task GrantPlanAsync(Guid companyId, string planCode)
    {
        await using var scope = Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
        var db = scope.ServiceProvider.GetRequiredService<BillingDbContext>();
        var plan = await db.PricingPlans.SingleAsync(p => p.PlanCode == planCode);
        var now = DateTime.UtcNow;
        db.TenantSubscriptions.Add(TenantSubscription.ActivateNew(companyId, plan.Id, plan.PlanCode, "EG", "EGP", 1m, now, now.AddMonths(1)));
        await db.SaveChangesAsync();
    }

    /// <summary>A plan that holds every feature the price page sells, for tests that are not about plans.</summary>
    public Task GrantPlanWithFeaturesAsync(Guid companyId, CompanyType type)
        => GrantPlanAsync(companyId, type == CompanyType.Developer ? "DEV_GROWTH" : "BRK_BUSINESS");

    public async Task InitializeAsync()
    {
        await _sqlServer.StartAsync();
        _ = Services; // Starting the host applies the real migrations.
    }

    /// <summary>Delivers waiting outbox events now, instead of waiting for the background worker.</summary>
    public async Task DeliverOutboxAsync()
    {
        using var scope = Services.CreateScope();
        while (await scope.ServiceProvider.GetRequiredService<OutboxDispatcher>().DispatchPendingAsync() > 0)
        {
        }
    }

    public async Task<User> EnsurePlatformAdminAsync(string email, string password, string role = "SuperAdmin")
    {
        using var scope = Services.CreateScope();
        var identityDb = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHashingService>();

        var normalized = email.Trim().ToUpperInvariant();
        var existing = await identityDb.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalized);
        if (existing is not null)
        {
            return existing;
        }

        var admin = User.CreatePlatformAdmin(email, "Platform Super Admin", role, hasher.HashPassword(password), emailConfirmed: true);
        identityDb.Users.Add(admin);
        await identityDb.SaveChangesAsync();
        return admin;
    }

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
        await _sqlServer.DisposeAsync();
        if (Directory.Exists(_storageFolder))
        {
            Directory.Delete(_storageFolder, recursive: true);
        }
    }
}

public sealed class ApiFoundationTests(FoundationWebApplicationFactory factory)
    : IClassFixture<FoundationWebApplicationFactory>
{
    [Fact]
    public async Task HealthEndpoints_ShouldReturnHealthyWithSecurityHeadersAndCorrelationId()
    {
        var client = factory.CreateClient();
        var correlationId = "test-corr-" + Guid.CreateVersion7();
        client.DefaultRequestHeaders.Add(PlatformHeaderNames.CorrelationId, correlationId);

        var live = await client.GetAsync("/health/live");
        live.StatusCode.ShouldBe(HttpStatusCode.OK);
        live.Headers.GetValues(PlatformHeaderNames.CorrelationId).Single().ShouldBe(correlationId);
        live.Headers.GetValues("X-Content-Type-Options").Single().ShouldBe("nosniff");
        live.Headers.GetValues("X-Frame-Options").Single().ShouldBe("DENY");

        var ready = await client.GetAsync("/health/ready");
        ready.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task SystemInfoEndpoint_ShouldReturnSeededPlatformSettingsFromDatabase()
    {
        var client = factory.CreateClient();
        var response = await client.GetAsync("/api/v1/system/info");

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var payload = await response.Content.ReadFromJsonAsync<JsonElement>();
        payload.GetProperty("apiVersion").GetString().ShouldBe("v1");
        payload.GetProperty("platformSettingsLoaded").GetInt32().ShouldBe(2);
    }

    [Fact]
    public async Task UnversionedEndpoint_ShouldReturnNotFound()
    {
        var client = factory.CreateClient();
        var response = await client.GetAsync("/api/system/info");

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }
}

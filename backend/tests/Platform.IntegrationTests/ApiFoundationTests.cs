using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Outbox;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Brokerage.Persistence;
using Platform.Modules.Catalog.Persistence;
using Platform.Modules.Chat.Persistence;
using Platform.Modules.Commissions.Persistence;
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
/// The whole API over in-memory SQLite, or over a real SQL Server (migrations and RLS included)
/// when TEST_SQLSERVER is set.
/// </summary>
public class FoundationWebApplicationFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly string _sqlitePath = Path.Combine(Path.GetTempPath(), $"yb-test-{Guid.NewGuid():N}.db");
    private readonly SqlServerTestDatabase? _sqlServer =
        string.IsNullOrWhiteSpace(SqlServerTestDatabase.ConfiguredServer) ? null : new SqlServerTestDatabase();
    private readonly string _storageFolder = Path.Combine(Path.GetTempPath(), $"yb-test-{Guid.NewGuid():N}");

    private string SqliteConnectionString => $"Data Source={_sqlitePath};Default Timeout=10;Pooling=True;";

    public const string TestSigningKey = "TestOnly_Deterministic_JwtSigningKey_AtLeast64CharactersLong_2026!!";

    public RecordingEmailSender Emails { get; } = new();
    public RecordingPushSender Pushes { get; } = new();

    protected virtual int CredentialsPerMinute => 10_000;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("Testing:UseSqlite", _sqlServer is null ? "true" : "false");
        builder.UseSetting("Outbox:Enabled", "false");
        builder.UseSetting("EarlyAccess:WorkerEnabled", "false");
        builder.UseSetting("Hangfire:Enabled", "false");
        builder.UseSetting("JWT_SIGNING_KEY", TestSigningKey);
        builder.UseSetting("Auth:RequireHttpsCookies", "false");
        builder.UseSetting("Auth:LocalStorageFolder", _storageFolder);
        builder.UseSetting("RateLimiting:DefaultPerMinute", "10000");
        builder.UseSetting("RateLimiting:CredentialsPerMinute", CredentialsPerMinute.ToString(CultureInfo.InvariantCulture));
        if (_sqlServer is not null)
        {
            builder.UseSetting("SQL_SERVER_CONNECTION_STRING", _sqlServer.ConnectionString);
        }

        builder.ConfigureServices(services =>
        {
            services.AddSingleton<IEmailSender>(Emails);
            services.AddSingleton<IPushNotificationSender>(Pushes);
            if (_sqlServer is not null)
            {
                return;
            }

            AddSqlite<PlatformDbContext>(services);
            AddSqlite<IdentityDbContext>(services);
            AddSqlite<TeamsDbContext>(services);
            AddSqlite<CatalogDbContext>(services);
            AddSqlite<MarketplaceDbContext>(services);
            AddSqlite<NotificationsDbContext>(services);
            AddSqlite<BrokerageDbContext>(services);
            AddSqlite<ChatDbContext>(services);
            AddSqlite<CrmDbContext>(services);
            AddSqlite<CommissionsDbContext>(services);
            AddSqlite<KnowledgeDbContext>(services);
            AddSqlite<PlatformAdminDbContext>(services);
        });
    }

    private void AddSqlite<TContext>(IServiceCollection services)
        where TContext : DbContext
        => services.AddDbContext<TContext>((sp, options) =>
        {
            options.UseSqlite(SqliteConnectionString);
            options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
        });

    public async Task InitializeAsync()
    {
        if (_sqlServer is not null)
        {
            await _sqlServer.StartAsync();
            _ = Services; // Starting the host applies the real migrations.
            return;
        }

        // Enable WAL mode so concurrent API requests in tests (e.g. parallel unit reservation) use separate connections safely.
        await using (var setupConn = new SqliteConnection(SqliteConnectionString))
        {
            await setupConn.OpenAsync();
            await using var walCmd = setupConn.CreateCommand();
            walCmd.CommandText = "PRAGMA journal_mode=WAL; PRAGMA busy_timeout=10000;";
            await walCmd.ExecuteNonQueryAsync();
        }

        using var scope = Services.CreateScope();

        await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().Database.EnsureCreatedAsync();
        var identityDb = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
        await identityDb.GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<TeamsDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<CatalogDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        var marketplaceDb = scope.ServiceProvider.GetRequiredService<MarketplaceDbContext>();
        await marketplaceDb.GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<NotificationsDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<BrokerageDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<ChatDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<CrmDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<CommissionsDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<KnowledgeDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        var adminDb = scope.ServiceProvider.GetRequiredService<PlatformAdminDbContext>();
        await adminDb.GetService<IRelationalDatabaseCreator>().CreateTablesAsync();

        // CreateTablesAsync creates the tables without their HasData rows
        await SeedSqliteIdentityRequirementsAsync(identityDb);
        await SeedSqliteMarketplaceCommunitiesAsync(marketplaceDb);
        await PlatformAdminSeeder.SeedDefaultRolesAsync(adminDb);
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

    private static async Task SeedSqliteIdentityRequirementsAsync(IdentityDbContext db)
    {
        if (await db.VerificationDocumentRequirements.AnyAsync())
        {
            return;
        }

        db.VerificationDocumentRequirements.AddRange(
            VerificationDocumentRequirement.Create("EG", Shared.Abstractions.CompanyType.Developer, "COMMERCIAL_REGISTER", "السجل التجاري الحديث", "Commercial Register", "صورة حديثة من السجل التجاري.", "Recent Commercial Register extract.", true, 1),
            VerificationDocumentRequirement.Create("EG", Shared.Abstractions.CompanyType.Developer, "TAX_CARD", "البطاقة الضريبية", "Tax Card", "البطاقة الضريبية السارية.", "Valid corporate Tax Card.", true, 2),
            VerificationDocumentRequirement.Create("EG", Shared.Abstractions.CompanyType.Developer, "AUTHORIZED_SIGNATORY_ID", "بطاقة المفوض", "Authorized Signatory ID", "هوية المفوض.", "Signatory ID.", true, 3),
            VerificationDocumentRequirement.Create("EG", Shared.Abstractions.CompanyType.Brokerage, "COMMERCIAL_REGISTER", "السجل التجاري الحديث", "Commercial Register", "صورة حديثة من السجل التجاري.", "Recent Commercial Register extract.", true, 1),
            VerificationDocumentRequirement.Create("EG", Shared.Abstractions.CompanyType.Brokerage, "TAX_CARD", "البطاقة الضريبية", "Tax Card", "البطاقة الضريبية السارية.", "Valid corporate Tax Card.", true, 2),
            VerificationDocumentRequirement.Create("EG", Shared.Abstractions.CompanyType.Brokerage, "GOEIC_REGISTRY_CERT", "شهادة القيد (GOEIC)", "GOEIC Registry Certificate", "شهادة القيد بسجل الوسطاء العقاريين.", "GOEIC brokerage registry certificate.", true, 3),
            VerificationDocumentRequirement.Create("EG", Shared.Abstractions.CompanyType.Brokerage, "AUTHORIZED_SIGNATORY_ID", "بطاقة المفوض", "Authorized Signatory ID", "هوية المفوض.", "Signatory ID.", true, 4));
        await db.SaveChangesAsync();
    }

    private static async Task SeedSqliteMarketplaceCommunitiesAsync(MarketplaceDbContext db)
    {
        if (await db.Communities.AnyAsync())
        {
            return;
        }

        db.Communities.AddRange(
            Community.Create("new-capital", "New Capital", "العاصمة الإدارية الجديدة", "Residential, administrative and commercial launches.", "إطلاقات سكنية وإدارية وتجارية.", null, null, 1),
            Community.Create("new-cairo", "New Cairo", "القاهرة الجديدة", "Fifth Settlement and Mostakbal City developments.", "مشروعات التجمع الخامس ومدينة المستقبل.", null, null, 2),
            Community.Create("north-coast", "North Coast", "الساحل الشمالي", "Coastal vacation communities.", "مشروعات الساحل الشمالي.", null, null, 3),
            Community.Create("west-cairo", "Sheikh Zayed & October", "الشيخ زايد وأكتوبر", "West Cairo residential compounds.", "مجمعات غرب القاهرة.", null, null, 4),
            Community.Create("commercial-admin", "Commercial & Admin", "التجاري والإداري", "Malls, offices and clinics.", "المولات والمكاتب والعيادات.", null, null, 5),
            Community.Create("luxury-coastal", "Luxury & Coastal", "العقارات الفاخرة والساحلية", "Signature villas and prime residences.", "الفيلات الفاخرة والوحدات المميزة.", null, null, 6));
        await db.SaveChangesAsync();
    }

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
        SqliteConnection.ClearAllPools();
        foreach (var suffix in new[] { "", "-wal", "-shm" })
        {
            var file = _sqlitePath + suffix;
            if (File.Exists(file))
            {
                try { File.Delete(file); } catch { /* Best-effort temp cleanup */ }
            }
        }
        if (_sqlServer is not null)
        {
            await _sqlServer.DisposeAsync();
        }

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

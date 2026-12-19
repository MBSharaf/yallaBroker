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
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

public sealed class FoundationWebApplicationFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly SqliteConnection _sqliteConnection = new("DataSource=:memory:");

    public const string TestSigningKey = "TestOnly_Deterministic_JwtSigningKey_AtLeast64CharactersLong_2026!!";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("Testing:UseSqlite", "true");
        builder.UseSetting("Hangfire:Enabled", "false");
        builder.UseSetting("JWT_SIGNING_KEY", TestSigningKey);
        builder.UseSetting("Auth:RequireHttpsCookies", "false");

        builder.ConfigureServices(services =>
        {
            services.AddDbContext<PlatformDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            services.AddDbContext<IdentityDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            services.AddDbContext<TeamsDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });
        });
    }

    public async Task InitializeAsync()
    {
        await _sqliteConnection.OpenAsync();
        using var scope = Services.CreateScope();

        var platformDb = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        await platformDb.Database.EnsureCreatedAsync();

        var identityDb = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
        var creator = identityDb.GetService<IRelationalDatabaseCreator>();
        await creator.CreateTablesAsync();

        var teamsDb = scope.ServiceProvider.GetRequiredService<TeamsDbContext>();
        await teamsDb.GetService<IRelationalDatabaseCreator>().CreateTablesAsync();

        // Seed Identity requirements on SQLite (CreateTablesAsync creates tables without HasData rows)
        await SeedSqliteIdentityRequirementsAsync(identityDb);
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

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
        await _sqliteConnection.DisposeAsync();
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

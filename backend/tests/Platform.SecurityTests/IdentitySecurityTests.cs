using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Brokerage.Persistence;
using Platform.Modules.Catalog.Persistence;
using Platform.Modules.Chat.Persistence;
using Platform.Modules.Commissions.Persistence;
using Platform.Modules.Crm.Persistence;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Knowledge.Persistence;
using Platform.Modules.Marketplace.Persistence;
using Platform.Modules.Notifications.Persistence;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.SecurityTests;

public sealed class SecurityApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly SqliteConnection _sqliteConnection = new("DataSource=:memory:");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("Testing:UseSqlite", "true");
        builder.UseSetting("Hangfire:Enabled", "false");
        builder.UseSetting("EarlyAccess:WorkerEnabled", "false");
        builder.UseSetting("JWT_SIGNING_KEY", "SecurityTest_Deterministic_JwtKey_AtLeast64CharactersLong_2026!!");
        builder.UseSetting("Auth:RequireHttpsCookies", "false");
        builder.UseSetting("Auth:LocalStorageFolder", Path.Combine(Path.GetTempPath(), "yb-security-tests"));
        builder.UseSetting("RateLimiting:DefaultPerMinute", "10000");
        builder.UseSetting("RateLimiting:CredentialsPerMinute", "10000");

        builder.ConfigureServices(services =>
        {
            services.AddSingleton<Platform.Shared.Contracts.IEmailSender>(new RecordingEmailSender());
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

            services.AddDbContext<CatalogDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            services.AddDbContext<TeamsDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            services.AddDbContext<MarketplaceDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            services.AddDbContext<NotificationsDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            services.AddDbContext<BrokerageDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            services.AddDbContext<ChatDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            services.AddDbContext<CrmDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            services.AddDbContext<CommissionsDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            services.AddDbContext<KnowledgeDbContext>((sp, options) =>
            {
                options.UseSqlite(_sqliteConnection);
                options.AddInterceptors(sp.GetRequiredService<AuditAndSoftDeleteInterceptor>());
            });

            services.AddDbContext<PlatformAdminDbContext>((sp, options) =>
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
        await identityDb.GetService<IRelationalDatabaseCreator>().CreateTablesAsync();

        var teamsDb = scope.ServiceProvider.GetRequiredService<TeamsDbContext>();
        await teamsDb.GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<CatalogDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<MarketplaceDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<NotificationsDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<BrokerageDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<ChatDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<CrmDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<CommissionsDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await scope.ServiceProvider.GetRequiredService<KnowledgeDbContext>().GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        var adminDb = scope.ServiceProvider.GetRequiredService<PlatformAdminDbContext>();
        await adminDb.GetService<IRelationalDatabaseCreator>().CreateTablesAsync();
        await PlatformAdminSeeder.SeedDefaultRolesAsync(adminDb);
    }

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
        await _sqliteConnection.DisposeAsync();
    }
}

public sealed class IdentitySecurityTests(SecurityApiFactory factory)
    : IClassFixture<SecurityApiFactory>
{
    private const string StrongPass = "SecStr0ng!Pass#2026";

    [Fact]
    public async Task RefreshTokenReuseAttack_ShouldRevokeEntireTokenFamilyAndInvalidateActiveJwtAndWriteAuditLog()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var client = factory.CreateClient();
        var reg = BuildReg(CompanyType.Developer, tag);
        (await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", reg)).StatusCode.ShouldBe(HttpStatusCode.Created);

        // Mobile login -> RT1
        var login1 = await MobileLoginAsync(client, reg.OwnerEmail, StrongPass, $"reuse-dev-{tag}");
        var rt1 = login1.RefreshToken!;

        // Legitimate refresh -> RT2 (RT1 is now rotated/revoked)
        var refresh2Resp = await MobileRefreshAsync(client, rt1);
        refresh2Resp.StatusCode.ShouldBe(HttpStatusCode.OK);
        var tokens2 = await refresh2Resp.Content.ReadFromJsonAsync<LoginOutcomeResponse>();
        tokens2.ShouldNotBeNull();
        var rt2 = tokens2.RefreshToken!;
        var jwt2 = tokens2.AccessToken!;

        // Attacker replays stolen RT1 -> MUST trigger REUSE DETECTION and revoke ENTIRE family!
        var replayResp = await MobileRefreshAsync(client, rt1);
        replayResp.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await replayResp.Content.ReadAsStringAsync()).ShouldContain("REFRESH_TOKEN_REUSE_DETECTED");

        // Legitimate RT2 is NOW ALSO REVOKED!
        (await MobileRefreshAsync(client, rt2)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // And active JWT2 is IMMEDIATELY rejected because SecurityStamp + Device were revoked!
        var authClient = factory.CreateClient();
        authClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", jwt2);
        (await authClient.GetAsync("/api/v1/auth/me")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);

        // AuditLog records the security incident!
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var auditExists = await db.AuditLogs.AnyAsync(a => a.Action == "SECURITY_REFRESH_TOKEN_REUSE_DETECTED");
        auditExists.ShouldBeTrue();
    }

    [Fact]
    public async Task CrossTenantVerificationDocumentIdor_AndAdminEndpointPrivilegeEscalation_ShouldBeBlocked()
    {
        var tagA = "A" + Guid.NewGuid().ToString("N")[..7];
        var tagB = "B" + Guid.NewGuid().ToString("N")[..7];
        var client = factory.CreateClient();

        var regA = BuildReg(CompanyType.Developer, tagA);
        var regB = BuildReg(CompanyType.Brokerage, tagB);
        var compA = await (await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", regA)).Content.ReadFromJsonAsync<CompanyRegistrationResponse>();
        var compB = await (await client.PostAsJsonAsync("/api/v1/onboarding/companies/register", regB)).Content.ReadFromJsonAsync<CompanyRegistrationResponse>();

        var loginB = await MobileLoginAsync(client, regB.OwnerEmail, StrongPass, $"idor-{tagB}");
        var clientB = factory.CreateClient();
        clientB.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", loginB.AccessToken);

        // 1. Company B tries IDOR presign against Company A's ID -> 404 Not Found!
        var idorPresign = await clientB.PostAsJsonAsync(
            $"/api/v1/onboarding/companies/{compA!.CompanyId}/documents/presign",
            new PresignDocumentRequest("COMMERCIAL_REGISTER", "fake.pdf", "application/pdf", 1024));
        idorPresign.StatusCode.ShouldBe(HttpStatusCode.NotFound);

        // 2. Company B tries attaching a forged StorageKey pointing into Company A's storage prefix -> 403 Forbidden!
        var forgedKey = $"tenants/{compA.CompanyId:N}/verification/COMMERCIAL_REGISTER_stolen.pdf";
        var idorAttach = await clientB.PostAsJsonAsync(
            $"/api/v1/onboarding/companies/{compB!.CompanyId}/documents",
            new AttachDocumentRequest("COMMERCIAL_REGISTER", "stolen.pdf", forgedKey, "application/pdf", 1024, null));
        idorAttach.StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        // 3. Company B tries calling Platform Admin endpoints or granting itself Platform VIP -> 403 Forbidden!
        (await clientB.GetAsync("/api/v1/admin/companies")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await clientB.PatchAsJsonAsync($"/api/v1/admin/companies/{compB.CompanyId}/platform-vip", new SetPlatformVipRequest(true))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    private static async Task<LoginOutcomeResponse> MobileLoginAsync(HttpClient client, string email, string password, string deviceId)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/login")
        {
            Content = JsonContent.Create(new LoginRequest(email, password, deviceId))
        };
        req.Headers.Add(PlatformHeaderNames.ClientPlatform, "ios");
        req.Headers.Add(PlatformHeaderNames.DeviceId, deviceId);
        var resp = await client.SendAsync(req);
        resp.StatusCode.ShouldBe(HttpStatusCode.OK);
        return (await resp.Content.ReadFromJsonAsync<LoginOutcomeResponse>())!;
    }

    private static async Task<HttpResponseMessage> MobileRefreshAsync(HttpClient client, string refreshToken)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/refresh")
        {
            Content = JsonContent.Create(new RefreshTokenRequest(refreshToken))
        };
        req.Headers.Add(PlatformHeaderNames.ClientPlatform, "ios");
        return await client.SendAsync(req);
    }

    private static RegisterCompanyRequest BuildReg(CompanyType type, string tag) => new(
        $"SecCo {tag}", $"SecCo {tag} LLC", type, "EG", $"SCR-{tag}", $"STC-{tag}", null,
        $"sec.{tag}@co.eg", "+201100000001", "Cairo", "Sec Contact", $"Owner {tag}", $"owner.{tag}@sec.eg", StrongPass, null);
}

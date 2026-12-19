using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

public sealed class FoundationWebApplicationFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly SqliteConnection _sqliteConnection = new("DataSource=:memory:");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("Testing:UseSqlite", "true");
        builder.UseSetting("Hangfire:Enabled", "false");

        builder.ConfigureServices(services =>
        {
            services.AddDbContext<PlatformDbContext>((sp, options) =>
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
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        await db.Database.EnsureCreatedAsync();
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

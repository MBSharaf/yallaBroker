using System.Net;
using Microsoft.AspNetCore.Hosting;
using Shouldly;
using Xunit;

namespace Platform.IntegrationTests;

/// <summary>The API with a built website in its web root, as in the container image.</summary>
public sealed class WebAppHostingFactory : FoundationWebApplicationFactory
{
    public const string PageMarker = "website-under-test";

    private readonly string _webRoot = Path.Combine(Path.GetTempPath(), $"yb-web-{Guid.NewGuid():N}");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        Directory.CreateDirectory(Path.Combine(_webRoot, "assets"));
        File.WriteAllText(Path.Combine(_webRoot, "index.html"), $"<!doctype html><html><head><title>YallaBroker</title></head><body>{PageMarker}</body></html>");
        File.WriteAllText(Path.Combine(_webRoot, "assets", "app-abc123.js"), "console.log('app');");

        base.ConfigureWebHost(builder);
        builder.UseWebRoot(_webRoot);
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing && Directory.Exists(_webRoot))
        {
            Directory.Delete(_webRoot, recursive: true);
        }
    }
}

public sealed class WebAppHostingTests(WebAppHostingFactory factory) : IClassFixture<WebAppHostingFactory>
{
    [Theory]
    [InlineData("/")]
    [InlineData("/login")]
    [InlineData("/portal/chat/agent-settings")]
    public async Task PageAddress_WhenWebsiteIsBundled_ReturnsTheWebsiteUncached(string path)
    {
        var response = await factory.CreateClient().GetAsync(path);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.Content.ReadAsStringAsync()).ShouldContain(WebAppHostingFactory.PageMarker);
        response.Headers.CacheControl!.NoCache.ShouldBeTrue();
        response.Headers.GetValues("X-Frame-Options").Single().ShouldBe("DENY");
    }

    [Fact]
    public async Task Page_WhenWebsiteIsBundled_MayRecordVoiceMessagesButApiMayNot()
    {
        var client = factory.CreateClient();

        var page = await client.GetAsync("/portal/chat");
        var api = await client.GetAsync("/api/v1/system/info");

        page.Headers.GetValues("Permissions-Policy").Single().ShouldContain("microphone=(self)");
        api.Headers.GetValues("Permissions-Policy").Single().ShouldContain("microphone=()");
    }

    [Fact]
    public async Task Asset_WhenWebsiteIsBundled_IsCachedForAYear()
    {
        var response = await factory.CreateClient().GetAsync("/assets/app-abc123.js");

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        response.Headers.CacheControl!.MaxAge.ShouldBe(TimeSpan.FromDays(365));
    }

    [Theory]
    [InlineData("/api/v1/no-such-route")]
    [InlineData("/api/system/info")]
    [InlineData("/hubs/no-such-hub")]
    [InlineData("/assets/missing.js")]
    public async Task UnknownServerAddress_WhenWebsiteIsBundled_StaysNotFound(string path)
    {
        var response = await factory.CreateClient().GetAsync(path);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await response.Content.ReadAsStringAsync()).ShouldNotContain(WebAppHostingFactory.PageMarker);
    }

    [Fact]
    public async Task ProtectedApi_WhenWebsiteIsBundled_StillNeedsSignIn()
    {
        var response = await factory.CreateClient().GetAsync("/api/v1/chat/conversations");

        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }
}

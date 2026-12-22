using System.Net;
using System.Net.Sockets;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Platform.Modules.Chat;
using Platform.Modules.Chat.Application;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.UnitTests;

/// <summary>
/// A company types the webhook address and our server calls it, so it must never reach our own network.
/// </summary>
public sealed class OutboundWebhookTargetTests
{
    [Theory]
    [InlineData("Production", "127.0.0.1", false)]
    [InlineData("Production", "localhost", false)]
    [InlineData("Development", "127.0.0.1", true)]
    public async Task WebhookClient_WhenTargetIsThisMachine_ConnectsOnlyInDevelopment(string environment, string host, bool reaches)
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var connected = listener.AcceptTcpClientAsync();
        var client = CreateWebhookClient(environment);
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(3));

        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        await Should.ThrowAsync<Exception>(() => client.GetAsync(new Uri($"http://{host}:{port}/"), timeout.Token));

        connected.IsCompletedSuccessfully.ShouldBe(reaches);
    }

    [Theory]
    [InlineData("https://ai.example.com/hook", true)]
    [InlineData("http://localhost:5055/hook", true)]
    [InlineData("http://ai.example.com/hook", false)]
    [InlineData("http://localhost.evil.example/hook", false)]
    [InlineData("http://127.0.0.1.evil.example/hook", false)]
    [InlineData("https://", false)]
    public async Task Validator_WhenWebhookAddressGiven_AcceptsOnlyHttpsOrThisMachine(string url, bool valid)
    {
        var request = new UpdateAiAgentConfigRequest("Assistant", "مساعد", true, false, url, 20, 3, null);

        var result = await new UpdateAiAgentConfigRequestValidator().ValidateAsync(request);

        result.Errors.Any(e => e.PropertyName == nameof(request.OutboundWebhookUrl)).ShouldBe(!valid);
    }

    [Theory]
    [InlineData("8.8.8.8", true)]
    [InlineData("2606:4700::1111", true)]
    [InlineData("172.32.0.1", true)]
    [InlineData("10.0.0.5", false)]
    [InlineData("172.16.0.1", false)]
    [InlineData("192.168.1.1", false)]
    [InlineData("169.254.169.254", false)]
    [InlineData("100.64.0.1", false)]
    [InlineData("0.0.0.0", false)]
    [InlineData("::1", false)]
    [InlineData("::ffff:10.0.0.5", false)]
    [InlineData("fd00::1", false)]
    [InlineData("fe80::1", false)]
    public void IsPublic_WhenAddressGiven_TellsInternetFromInternal(string address, bool expected)
        => PublicAddressGuard.IsPublic(IPAddress.Parse(address)).ShouldBe(expected);

    private static HttpClient CreateWebhookClient(string environment)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { ["Testing:UseSqlite"] = "true" })
            .Build();
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSingleton<IHostEnvironment>(new TestEnvironment(environment));
        services.AddChatModule(configuration);
        return services.BuildServiceProvider()
            .GetRequiredService<IHttpClientFactory>()
            .CreateClient(OutboundWebhookDispatcher.HttpClientName);
    }

    private sealed class TestEnvironment(string name) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = name;
        public string ApplicationName { get; set; } = "Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}

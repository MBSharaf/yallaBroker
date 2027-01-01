using System.Collections.Concurrent;
using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Platform.Modules.Notifications.Push;
using Platform.Shared.Abstractions;

namespace Platform.UnitTests;

/// <summary>Answers in place of Expo, and keeps what it was asked and what was logged.</summary>
internal sealed class FakeExpo : HttpMessageHandler, IHttpClientFactory, IPushTokenCleaner, IDateTimeProvider
{
    private readonly Queue<Func<HttpResponseMessage>> _answers = new();

    public List<(Uri Address, JsonElement Body)> Requests { get; } = [];
    public List<string> RemovedTokens { get; } = [];
    public List<string> Names { get; } = [];
    public LogLines Log { get; } = new();
    public PushReceiptQueue Queue { get; init; } = new();
    public DateTime UtcNow { get; set; } = new(2027, 1, 1, 9, 0, 0, DateTimeKind.Utc);
    public DateOnly UtcToday => DateOnly.FromDateTime(UtcNow);
    public PushNotificationOptions Options { get; } = new() { ExpoEnabled = true, RetryDelay = TimeSpan.Zero, ExpoAccessToken = "secret-access-token" };

    public FakeExpo Answers(string json, HttpStatusCode status = HttpStatusCode.OK)
    {
        _answers.Enqueue(() => new HttpResponseMessage(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") });
        return this;
    }

    public FakeExpo Fails(Exception error)
    {
        _answers.Enqueue(() => throw error);
        return this;
    }

    public ExpoPushNotificationSender Sender() => new(
        Client(), Queue, Microsoft.Extensions.Options.Options.Create(Options), this, Log.For<ExpoPushNotificationSender>());

    public PushReceiptChecker Checker() => new(
        Queue, Client(), this, Microsoft.Extensions.Options.Options.Create(Options), this, Log.For<PushReceiptChecker>());

    public HttpClient CreateClient(string name)
    {
        Names.Add(name);
        return new HttpClient(this, disposeHandler: false);
    }

    public Task RemoveAsync(IReadOnlyCollection<string> tokens, DateTime sentAtUtc, CancellationToken ct = default)
    {
        RemovedTokens.AddRange(tokens);
        return Task.CompletedTask;
    }

    public Task RemoveCompanyAsync(Guid companyId, CancellationToken ct = default) => throw new NotSupportedException();

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var body = await request.Content!.ReadAsStringAsync(cancellationToken);
        Requests.Add((request.RequestUri!, JsonSerializer.Deserialize<JsonElement>(body)));
        return _answers.Dequeue()();
    }

    private ExpoPushClient Client() => new(this, Microsoft.Extensions.Options.Options.Create(Options), Log.For<ExpoPushClient>());
}

internal sealed class LogLines
{
    private readonly ConcurrentQueue<string> _lines = new();

    public string All => string.Join('\n', _lines);

    public ILogger<T> For<T>() => new Logger<T>(_lines);

    private sealed class Logger<T>(ConcurrentQueue<string> lines) : ILogger<T>
    {
        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
            => lines.Enqueue($"{logLevel}: {formatter(state, exception)}");
    }
}

using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Platform.Infrastructure.Outbox;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.UnitTests;

public sealed class OutboxDispatcherTests : IAsyncLifetime
{
    private const string Known = "test.known";

    private readonly string _file = Path.Combine(Path.GetTempPath(), $"outbox-{Guid.NewGuid():N}.db");
    private readonly Clock _clock = new();
    private readonly Handler _handler = new();
    private readonly OutboxOptions _options = new() { BatchSize = 10, MaxParallelism = 4, CleanupBatchSize = 3 };
    private ServiceProvider _services = null!;

    public async Task InitializeAsync()
    {
        _services = new ServiceCollection()
            .AddLogging()
            .AddScoped<TenantContext>()
            .AddScoped<ITenantContext>(sp => sp.GetRequiredService<TenantContext>())
            .AddDbContext<PlatformDbContext>(o => o.UseSqlite($"Data Source={_file}"))
            .AddSingleton<IDateTimeProvider>(_clock)
            .AddSingleton<IOutboxEventHandler>(_handler)
            .AddSingleton(Options.Create(_options))
            .AddScoped<OutboxCleaner>()
            .BuildServiceProvider();
        await UseDbAsync(db => db.Database.EnsureCreatedAsync());
    }

    public async Task DisposeAsync()
    {
        await _services.DisposeAsync();
        SqliteConnection.ClearAllPools();
        File.Delete(_file);
    }

    [Fact]
    public async Task Drain_DeliversMoreThanOneBatchOnceEach_WithBoundedParallelism()
    {
        await AddAsync(35);

        await Dispatcher().DrainAsync(CancellationToken.None);

        _handler.Handled.Count.ShouldBe(35);
        _handler.Handled.Distinct().Count().ShouldBe(35);
        _handler.MostAtOnce.ShouldBeInRange(2, _options.MaxParallelism);
        (await StatusesAsync()).ShouldAllBe(s => s == OutboxMessageStatus.Processed);
    }

    [Fact]
    public async Task TwoDispatchers_NeverDeliverTheSameEventTwice()
    {
        await AddAsync(30);

        await Task.WhenAll(Dispatcher().DrainAsync(CancellationToken.None), Dispatcher().DrainAsync(CancellationToken.None));

        _handler.Handled.Count.ShouldBe(30);
        _handler.Handled.Distinct().Count().ShouldBe(30);
    }

    [Fact]
    public async Task Failure_RetriesWithBackoff_ThenBecomesDeadLetter()
    {
        await AddAsync(1);
        // A time-out of a handler is a failure too, not a stop of the worker.
        _handler.Fail = () => new TaskCanceledException("mail server timed out");

        (await Dispatcher().DispatchPendingAsync()).ShouldBe(0);
        var failed = await SingleAsync();
        failed.Status.ShouldBe(OutboxMessageStatus.Failed);
        failed.RetryCount.ShouldBe(1);
        failed.NextRetryAtUtc.ShouldBe(_clock.UtcNow.AddSeconds(10));

        await Dispatcher().DispatchPendingAsync();
        _handler.Calls.ShouldBe(1);

        for (var attempt = 2; attempt <= 6; attempt++)
        {
            _clock.UtcNow = _clock.UtcNow.AddHours(4);
            await Dispatcher().DispatchPendingAsync();
        }

        (await SingleAsync()).Status.ShouldBe(OutboxMessageStatus.DeadLetter);
        _clock.UtcNow = _clock.UtcNow.AddDays(1);
        await Dispatcher().DispatchPendingAsync();
        _handler.Calls.ShouldBe(6);
    }

    [Fact]
    public async Task ClaimOfAStoppedProcess_IsDueAgainWhenItsLeaseEnds()
    {
        await AddAsync(1);
        await UseDbAsync(db => db.OutboxMessages.ExecuteUpdateAsync(s => s
            .SetProperty(m => m.Status, OutboxMessageStatus.Processing)
            .SetProperty(m => m.NextRetryAtUtc, _clock.UtcNow.AddMinutes(2))));

        (await Dispatcher().DispatchPendingAsync()).ShouldBe(0);
        _clock.UtcNow = _clock.UtcNow.AddMinutes(3);
        (await Dispatcher().DispatchPendingAsync()).ShouldBe(1);
    }

    [Fact]
    public async Task Cleaner_DeletesOnlyOldDeliveredEvents()
    {
        await AddAsync(8);
        await Dispatcher().DrainAsync(CancellationToken.None);
        await AddAsync(1, "test.without_handler");
        _clock.UtcNow = _clock.UtcNow.AddDays(_options.RetentionDays + 1);
        await AddAsync(2);
        await Dispatcher().DrainAsync(CancellationToken.None);

        await using var scope = _services.CreateAsyncScope();
        (await scope.ServiceProvider.GetRequiredService<OutboxCleaner>().DeleteOldAsync()).ShouldBe(8);

        (await StatusesAsync()).ShouldBe(
            [OutboxMessageStatus.Pending, OutboxMessageStatus.Processed, OutboxMessageStatus.Processed], ignoreOrder: true);
    }

    private OutboxDispatcher Dispatcher() => new(
        _services.GetRequiredService<IServiceScopeFactory>(), _clock, Options.Create(_options),
        _services.GetRequiredService<ILogger<OutboxDispatcher>>());

    private Task AddAsync(int count, string eventType = Known) => UseDbAsync(db =>
    {
        db.OutboxMessages.AddRange(Enumerable.Range(0, count).Select(_ =>
        {
            var id = Guid.CreateVersion7();
            return OutboxMessage.Create(id, null, eventType, id.ToString(), "test", _clock.UtcNow);
        }));
        return db.SaveChangesAsync();
    });

    private async Task<List<OutboxMessageStatus>> StatusesAsync()
    {
        List<OutboxMessageStatus> statuses = [];
        await UseDbAsync(async db => statuses = await db.OutboxMessages.Select(m => m.Status).ToListAsync());
        return statuses;
    }

    private async Task<OutboxMessage> SingleAsync()
    {
        OutboxMessage? message = null;
        await UseDbAsync(async db => message = await db.OutboxMessages.AsNoTracking().SingleAsync());
        return message!;
    }

    private async Task UseDbAsync(Func<PlatformDbContext, Task> use)
    {
        await using var scope = _services.CreateAsyncScope();
        await use(scope.ServiceProvider.GetRequiredService<PlatformDbContext>());
    }

    private sealed class Clock : IDateTimeProvider
    {
        public DateTime UtcNow { get; set; } = new(2027, 1, 2, 10, 0, 0, DateTimeKind.Utc);
        public DateOnly UtcToday => DateOnly.FromDateTime(UtcNow);
    }

    private sealed class Handler : IOutboxEventHandler
    {
        private int _running;
        private int _calls;
        private int _mostAtOnce;

        public string EventType => Known;
        public System.Collections.Concurrent.ConcurrentQueue<string> Handled { get; } = new();
        public Func<Exception>? Fail { get; set; }
        public int Calls => _calls;
        public int MostAtOnce => _mostAtOnce;

        public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref _calls);
            var running = Interlocked.Increment(ref _running);
            InterlockedMax(ref _mostAtOnce, running);
            await Task.Delay(15, cancellationToken);
            Interlocked.Decrement(ref _running);
            if (Fail is not null)
            {
                throw Fail();
            }

            Handled.Enqueue(payloadJson);
        }

        private static void InterlockedMax(ref int target, int value)
        {
            int seen;
            while ((seen = Volatile.Read(ref target)) < value && Interlocked.CompareExchange(ref target, value, seen) != seen)
            {
            }
        }
    }
}

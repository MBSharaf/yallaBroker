using System.Collections.Concurrent;
using System.Threading.Channels;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Chat.Application;

/// <summary>Speed of the webhook deliveries to the AI agents. Every value has a default that fits one API process.</summary>
public sealed class WebhookDeliveryOptions
{
    public const string SectionName = "ChatWebhooks";

    /// <summary>Requests to AI endpoints that may be open at the same time. A waiting request holds no database connection.</summary>
    public int MaxParallelism { get; set; } = 128;

    /// <summary>The share of one developer, so a slow endpoint cannot hold up the chats of the others.</summary>
    public int MaxParallelismPerDeveloper { get; set; } = 32;

    /// <summary>Deliveries read from the database in one query.</summary>
    public int BatchSize { get; set; } = 200;

    /// <summary>The safety net for retries, for other replicas and after a restart. A new message does not wait for it.</summary>
    public int PollMilliseconds { get; set; } = 1000;
}

/// <summary>
/// Sends the due webhook deliveries side by side. The database holds the queue, so nothing is lost when the process stops,
/// and every delivery is claimed there before it is sent. Messages of one conversation go out one after the other.
/// </summary>
public sealed class WebhookDeliveryPump(
    IServiceScopeFactory scopeFactory,
    IDateTimeProvider clock,
    IOptions<WebhookDeliveryOptions> options,
    ILogger<WebhookDeliveryPump> logger)
{
    private sealed record DueDelivery(Guid Id, Guid DeveloperTenantId, Guid? ConversationId)
    {
        /// <summary>Two deliveries with the same key are never sent at the same time.</summary>
        public Guid OrderKey => ConversationId ?? Id;
    }

    private readonly WebhookDeliveryOptions _options = options.Value;
    private readonly Channel<bool> _wake = Channel.CreateBounded<bool>(
        new BoundedChannelOptions(1) { FullMode = BoundedChannelFullMode.DropWrite });

    /// <summary>What this process sends now, by <see cref="DueDelivery.OrderKey"/>.</summary>
    private readonly ConcurrentDictionary<Guid, DueDelivery> _sending = new();

    /// <summary>Says that a new delivery waits in the database.</summary>
    public void Wake() => _wake.Writer.TryWrite(true);

    /// <summary>Sends until the process stops.</summary>
    public Task RunAsync(CancellationToken cancellationToken) => PumpAsync(untilIdle: false, cancellationToken);

    /// <summary>Sends everything that is due now and waits for the answers.</summary>
    public Task DrainAsync(CancellationToken cancellationToken = default) => PumpAsync(untilIdle: true, cancellationToken);

    private async Task PumpAsync(bool untilIdle, CancellationToken cancellationToken)
    {
        var sends = new ConcurrentDictionary<Guid, Task>();
        try
        {
            while (true)
            {
                // Seen before the query, so a delivery that ends during the query leads to one more look.
                var wasIdle = _sending.IsEmpty;
                var started = await StartDueAsync(sends, untilIdle, cancellationToken);
                if (started > 0)
                {
                    continue;
                }

                if (untilIdle && wasIdle)
                {
                    return;
                }

                await WaitAsync(cancellationToken);
            }
        }
        finally
        {
            await Task.WhenAll(sends.Values);
        }
    }

    private async Task<int> StartDueAsync(ConcurrentDictionary<Guid, Task> sends, bool propagateErrors, CancellationToken cancellationToken)
    {
        IReadOnlyList<DueDelivery> due;
        try
        {
            due = _sending.Count >= _options.MaxParallelism ? [] : await ReadDueAsync(cancellationToken);
        }
        catch (Exception ex) when (!propagateErrors && !cancellationToken.IsCancellationRequested)
        {
            // The database may be restarting. The next look tries again.
            logger.LogError(ex, "Reading the due webhook deliveries failed");
            return 0;
        }

        var started = 0;
        foreach (var delivery in due)
        {
            if (_sending.Count >= _options.MaxParallelism)
            {
                break;
            }

            if (IsDeveloperBusy(delivery.DeveloperTenantId) || !_sending.TryAdd(delivery.OrderKey, delivery))
            {
                continue;
            }

            started++;
            var send = Task.Run(() => SendAsync(delivery, cancellationToken), CancellationToken.None);
            sends[delivery.Id] = send;
            _ = send.ContinueWith(_ => sends.TryRemove(new(delivery.Id, send)), CancellationToken.None, TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default);
        }

        return started;
    }

    private bool IsDeveloperBusy(Guid developerTenantId)
        => _sending.Values.Count(d => d.DeveloperTenantId == developerTenantId) >= _options.MaxParallelismPerDeveloper;

    private async Task<IReadOnlyList<DueDelivery>> ReadDueAsync(CancellationToken cancellationToken)
    {
        // The rows of busy developers stay out of the batch, or they would hide the rows of the others behind them.
        var busyDevelopers = _sending.Values.GroupBy(d => d.DeveloperTenantId)
            .Where(g => g.Count() >= _options.MaxParallelismPerDeveloper)
            .Select(g => g.Key)
            .ToArray();
        var now = clock.UtcNow;

        await using var scope = scopeFactory.CreateAsyncScope();
        using var bypass = scope.ServiceProvider.GetRequiredService<TenantContext>().BeginTemporarySystemBypass();
        return await scope.ServiceProvider.GetRequiredService<ChatDbContext>().WebhookDeliveries.AsNoTracking().IgnoreQueryFilters()
            .Where(WebhookDelivery.IsDueAt(now))
            .Where(d => !busyDevelopers.Contains(d.TenantId))
            .OrderBy(d => d.NextRetryAtUtc)
            .Take(_options.BatchSize)
            .Select(d => new DueDelivery(d.Id, d.TenantId, d.ConversationId))
            .ToListAsync(cancellationToken);
    }

    private async Task SendAsync(DueDelivery delivery, CancellationToken cancellationToken)
    {
        try
        {
            await using var scope = scopeFactory.CreateAsyncScope();
            await scope.ServiceProvider.GetRequiredService<IOutboundWebhookDispatcher>().DeliverByIdAsync(delivery.Id, cancellationToken);
        }
        catch (Exception) when (cancellationToken.IsCancellationRequested)
        {
            // The process stops. The delivery is due again when its claim ends.
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Webhook delivery {DeliveryId} could not be sent or recorded", delivery.Id);
        }
        finally
        {
            _sending.TryRemove(delivery.OrderKey, out _);
            // The next message of this conversation or of this developer may wait for this place.
            Wake();
        }
    }

    private async Task WaitAsync(CancellationToken cancellationToken)
    {
        using var poll = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        poll.CancelAfter(Math.Max(50, _options.PollMilliseconds));
        try
        {
            await _wake.Reader.ReadAsync(poll.Token);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
        }
    }
}

public sealed class WebhookDeliveryWorker(WebhookDeliveryPump pump) : BackgroundService
{
    protected override Task ExecuteAsync(CancellationToken stoppingToken) => pump.RunAsync(stoppingToken);
}

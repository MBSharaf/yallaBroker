using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Infrastructure.Outbox;

/// <summary>Delivers outbox events to their handlers with exponential backoff and a dead letter state.</summary>
public sealed class OutboxDispatcher(
    PlatformDbContext db,
    TenantContext tenantContext,
    IEnumerable<IOutboxEventHandler> handlers,
    IDateTimeProvider clock,
    ILogger<OutboxDispatcher> logger)
{
    private const int BatchSize = 20;
    private const int MaxAttempts = 6;
    private static readonly TimeSpan ClaimLease = TimeSpan.FromMinutes(2);

    /// <returns>The number of events delivered.</returns>
    public async Task<int> DispatchPendingAsync(CancellationToken cancellationToken = default)
    {
        tenantContext.SetSystemWorkerContext("outbox-dispatcher");
        var handlersByType = handlers.ToLookup(h => h.EventType);
        var eventTypes = handlersByType.Select(g => g.Key).ToArray();
        var now = clock.UtcNow;

        // A claim that outlived its lease belonged to a process that died, so it is due again.
        var due = await db.OutboxMessages
            .Where(m => eventTypes.Contains(m.EventType)
                && m.Status != OutboxMessageStatus.Processed
                && m.Status != OutboxMessageStatus.DeadLetter
                && (m.NextRetryAtUtc == null || m.NextRetryAtUtc <= now))
            .OrderBy(m => m.OccurredAtUtc)
            .Take(BatchSize)
            .ToListAsync(cancellationToken);

        var delivered = 0;
        foreach (var message in due)
        {
            if (!await TryClaimAsync(message, now, cancellationToken))
            {
                continue;
            }

            try
            {
                foreach (var handler in handlersByType[message.EventType])
                {
                    await handler.HandleAsync(message.PayloadJson, cancellationToken);
                }

                message.MarkProcessed(clock.UtcNow);
                delivered++;
            }
            // The timeout of an outbound call is an OperationCanceledException too. It is a failure to retry, not a stop.
            catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
            {
                var attempt = message.RetryCount + 1;
                var retryAt = clock.UtcNow.AddSeconds(10 * Math.Pow(4, attempt - 1));
                message.RecordFailure(ex.Message, retryAt, moveToDeadLetter: attempt >= MaxAttempts);
                logger.LogWarning(ex, "Outbox event {EventType} {EventId} failed on attempt {Attempt}", message.EventType, message.Id, attempt);
            }

            db.OutboxMessages.Update(message);
            await db.SaveChangesAsync(cancellationToken);
        }

        return delivered;
    }

    /// <summary>Atomic across replicas: only one of them sees the row in the state it was read in.</summary>
    private async Task<bool> TryClaimAsync(OutboxMessage message, DateTime now, CancellationToken cancellationToken)
    {
        var claimed = await db.OutboxMessages
            .Where(m => m.Id == message.Id
                && m.Status == message.Status
                && (m.NextRetryAtUtc == null || m.NextRetryAtUtc <= now))
            .ExecuteUpdateAsync(
                set => set
                    .SetProperty(m => m.Status, OutboxMessageStatus.Processing)
                    .SetProperty(m => m.NextRetryAtUtc, now.Add(ClaimLease)),
                cancellationToken);
        return claimed == 1;
    }
}

public sealed class OutboxDispatcherWorker(
    IServiceScopeFactory scopeFactory,
    ILogger<OutboxDispatcherWorker> logger) : BackgroundService
{
    private static readonly TimeSpan PollInterval = TimeSpan.FromSeconds(5);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(PollInterval);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<OutboxDispatcher>().DispatchPendingAsync(stoppingToken);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                // The database may be restarting. The next tick tries again.
                logger.LogError(ex, "Outbox polling failed");
            }
        }
    }
}

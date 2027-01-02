using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Infrastructure.Outbox;

/// <summary>
/// Delivers outbox events to their handlers with exponential backoff and a dead letter state.
/// Events run side by side, each in its own scope, so handlers must not count on the order of two events.
/// </summary>
public sealed class OutboxDispatcher(
    IServiceScopeFactory scopeFactory,
    IDateTimeProvider clock,
    IOptions<OutboxOptions> options,
    ILogger<OutboxDispatcher> logger)
{
    private const int MaxAttempts = 6;
    private static readonly TimeSpan ClaimLease = TimeSpan.FromMinutes(2);

    private readonly int _batchSize = Math.Max(1, options.Value.BatchSize);
    private readonly int _maxParallelism = Math.Max(1, options.Value.MaxParallelism);

    /// <summary>Delivers one batch of due events and waits for all of them.</summary>
    /// <returns>The number of events delivered.</returns>
    public async Task<int> DispatchPendingAsync(CancellationToken cancellationToken = default)
    {
        var delivered = 0;
        await Parallel.ForEachAsync(
            await ReadDueAsync(cancellationToken),
            new ParallelOptions { MaxDegreeOfParallelism = _maxParallelism, CancellationToken = cancellationToken },
            async (message, ct) =>
            {
                if (await DeliverAsync(message, ct))
                {
                    Interlocked.Increment(ref delivered);
                }
            });
        return delivered;
    }

    /// <summary>Delivers until no due event is left. One slow event holds one slot, not the events after it.</summary>
    public async Task DrainAsync(CancellationToken cancellationToken)
    {
        // A database that refuses the results would refuse the next batch too, so the next poll tries again.
        using var refused = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        using var slots = new SemaphoreSlim(_maxParallelism);
        try
        {
            IReadOnlyList<OutboxMessage> due;
            do
            {
                due = await ReadDueAsync(cancellationToken);
                foreach (var message in due)
                {
                    await slots.WaitAsync(refused.Token);
                    _ = DeliverInSlotAsync(message, slots, refused, cancellationToken);
                }
            }
            while (due.Count == _batchSize && !refused.IsCancellationRequested);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested && refused.IsCancellationRequested)
        {
        }
        finally
        {
            // Every slot is free again only when every started event ended, also while the process stops.
            for (var slot = 0; slot < _maxParallelism; slot++)
            {
                await slots.WaitAsync(CancellationToken.None);
            }
        }
    }

    private async Task DeliverInSlotAsync(
        OutboxMessage message, SemaphoreSlim slots, CancellationTokenSource refused, CancellationToken cancellationToken)
    {
        try
        {
            await DeliverAsync(message, cancellationToken);
        }
        catch (Exception) when (cancellationToken.IsCancellationRequested)
        {
            // The process stops. The event is due again when its lease ends.
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Outbox event {EventType} {EventId} could not be recorded", message.EventType, message.Id);
            await refused.CancelAsync();
        }
        finally
        {
            slots.Release();
        }
    }

    private async Task<IReadOnlyList<OutboxMessage>> ReadDueAsync(CancellationToken cancellationToken)
    {
        await using var scope = CreateWorkerScope();
        var eventTypes = scope.ServiceProvider.GetServices<IOutboxEventHandler>().Select(h => h.EventType).Distinct().ToArray();
        var now = clock.UtcNow;

        // A claim that outlived its lease belonged to a process that died, so it is due again.
        var messages = scope.ServiceProvider.GetRequiredService<PlatformDbContext>().OutboxMessages.AsNoTracking();
        // Only the ids: asked for whole rows, SQL Server may read the table with all delivered events instead of the small index.
        var ids = await messages
            .Where(m => eventTypes.Contains(m.EventType)
                && m.Status != OutboxMessageStatus.Processed
                && m.Status != OutboxMessageStatus.DeadLetter
                && (m.NextRetryAtUtc == null || m.NextRetryAtUtc <= now))
            .OrderBy(m => m.OccurredAtUtc)
            .Take(_batchSize)
            .Select(m => m.Id)
            .ToListAsync(cancellationToken);
        return ids.Count == 0
            ? []
            : await messages.Where(m => ids.Contains(m.Id)).OrderBy(m => m.OccurredAtUtc).ToListAsync(cancellationToken);
    }

    private async Task<bool> DeliverAsync(OutboxMessage message, CancellationToken cancellationToken)
    {
        await using var scope = CreateWorkerScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        if (!await TryClaimAsync(db, message, cancellationToken))
        {
            return false;
        }

        var failure = await HandleWithLeaseAsync(scope.ServiceProvider, message, cancellationToken);

        // A failed handler may have left changes of its own behind.
        db.ChangeTracker.Clear();
        db.OutboxMessages.Attach(message);
        if (failure is null)
        {
            message.MarkProcessed(clock.UtcNow);
        }
        else
        {
            var attempt = message.RetryCount + 1;
            var retryAt = clock.UtcNow.AddSeconds(10 * Math.Pow(4, attempt - 1));
            message.RecordFailure(failure.Message, retryAt, moveToDeadLetter: attempt >= MaxAttempts);
            logger.LogWarning(failure, "Outbox event {EventType} {EventId} failed on attempt {Attempt}", message.EventType, message.Id, attempt);
        }

        await db.SaveChangesAsync(cancellationToken);
        return failure is null;
    }

    /// <summary>A notification for everyone takes longer than one lease. Without a new one, a second worker would start it again.</summary>
    private async Task<Exception?> HandleWithLeaseAsync(IServiceProvider services, OutboxMessage message, CancellationToken cancellationToken)
    {
        using var handled = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        var renewal = RenewLeaseAsync(message.Id, handled.Token);
        try
        {
            return await HandleAsync(services, message, cancellationToken);
        }
        finally
        {
            await handled.CancelAsync();
            await renewal;
        }
    }

    private async Task RenewLeaseAsync(Guid messageId, CancellationToken cancellationToken)
    {
        while (true)
        {
            try
            {
                await Task.Delay(ClaimLease / 3, cancellationToken);
                var leaseEnd = clock.UtcNow.Add(ClaimLease);
                await using var scope = CreateWorkerScope();
                await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().OutboxMessages
                    .Where(m => m.Id == messageId && m.Status == OutboxMessageStatus.Processing)
                    .ExecuteUpdateAsync(set => set.SetProperty(m => m.NextRetryAtUtc, leaseEnd), cancellationToken);
            }
            catch (Exception) when (cancellationToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "The lease of outbox event {EventId} could not be renewed", messageId);
            }
        }
    }

    private static async Task<Exception?> HandleAsync(IServiceProvider services, OutboxMessage message, CancellationToken cancellationToken)
    {
        try
        {
            foreach (var handler in services.GetServices<IOutboxEventHandler>().Where(h => h.EventType == message.EventType))
            {
                await handler.HandleAsync(message.PayloadJson, cancellationToken);
            }

            return null;
        }
        // The timeout of an outbound call is an OperationCanceledException too. It is a failure to retry, not a stop.
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            return ex;
        }
    }

    /// <summary>Atomic across replicas: only one of them sees the row in the state it was read in.</summary>
    private async Task<bool> TryClaimAsync(PlatformDbContext db, OutboxMessage message, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        var leaseEnd = now.Add(ClaimLease);
        var claimed = await db.OutboxMessages
            .Where(m => m.Id == message.Id
                && m.Status == message.Status
                && (m.NextRetryAtUtc == null || m.NextRetryAtUtc <= now))
            .ExecuteUpdateAsync(
                set => set
                    .SetProperty(m => m.Status, OutboxMessageStatus.Processing)
                    .SetProperty(m => m.NextRetryAtUtc, leaseEnd),
                cancellationToken);
        if (claimed != 1)
        {
            return false;
        }

        message.MarkClaimed(leaseEnd);
        return true;
    }

    private AsyncServiceScope CreateWorkerScope()
    {
        var scope = scopeFactory.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext("outbox-dispatcher");
        return scope;
    }
}

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Abstractions;

namespace Platform.Infrastructure.Outbox;

/// <summary>Deletes old delivered events in small steps. Failed and dead letter events stay for the platform team.</summary>
public sealed class OutboxCleaner(
    PlatformDbContext db,
    TenantContext tenantContext,
    IDateTimeProvider clock,
    IOptions<OutboxOptions> options)
{
    /// <returns>The number of events deleted.</returns>
    public async Task<int> DeleteOldAsync(CancellationToken cancellationToken = default)
    {
        if (options.Value.RetentionDays <= 0)
        {
            return 0;
        }

        tenantContext.SetSystemWorkerContext("outbox-cleaner");
        var before = clock.UtcNow.AddDays(-options.Value.RetentionDays);
        var batchSize = Math.Max(1, options.Value.CleanupBatchSize);
        var total = 0;
        int deleted;
        do
        {
            // A delivered event has no retry time. Naming that lets the index on (Status, NextRetryAtUtc, OccurredAtUtc) find the rows.
            deleted = await db.OutboxMessages
                .Where(m => m.Status == OutboxMessageStatus.Processed && m.NextRetryAtUtc == null && m.OccurredAtUtc < before)
                .OrderBy(m => m.OccurredAtUtc)
                .Take(batchSize)
                .ExecuteDeleteAsync(cancellationToken);
            total += deleted;
        }
        while (deleted == batchSize);

        return total;
    }
}

public sealed class OutboxCleanerWorker(
    IServiceScopeFactory scopeFactory,
    IOptions<OutboxOptions> options,
    ILogger<OutboxCleanerWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(Math.Max(1, options.Value.CleanupIntervalMinutes)));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<OutboxCleaner>().DeleteOldAsync(stoppingToken);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogError(ex, "Outbox clean-up failed");
            }
        }
    }
}

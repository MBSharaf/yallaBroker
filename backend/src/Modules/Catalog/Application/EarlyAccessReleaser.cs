using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;

namespace Platform.Modules.Catalog.Application;

/// <summary>
/// Turns finished early access into public. Row-Level Security already opens the rows on the exact second.
/// Emits ONE aggregated Outbox event per project (preventing notification storms) and serializes multi-replica
/// runs via SQL Server sp_getapplock when running outside Hangfire.
/// </summary>
public sealed class EarlyAccessReleaser(CatalogDbContext db, TenantContext tenant, IDateTimeProvider clock)
{
    private const int BatchSize = 200;

    public async Task<int> ReleaseDueAsync(CancellationToken ct = default)
    {
        tenant.SetSystemWorkerContext("early-access-releaser");

        if (db.Database.IsSqlServer())
        {
            // EnableRetryOnFailure only accepts a manual transaction when the whole unit runs inside its strategy.
            return await db.Database.CreateExecutionStrategy().ExecuteAsync(ReleaseInTransactionAsync, ct);
        }

        return await ReleaseBatchAsync(ct);
    }

    private async Task<int> ReleaseInTransactionAsync(CancellationToken ct)
    {
        db.ChangeTracker.Clear();
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        if (await AcquireAppLockAsync(ct) < 0)
        {
            // Another API replica is already executing this tick.
            return 0;
        }

        var released = await ReleaseBatchAsync(ct);
        await tx.CommitAsync(ct);
        return released;
    }

    private async Task<int> ReleaseBatchAsync(CancellationToken ct)
    {
        var now = clock.UtcNow;
        var projects = await db.Projects
            .Where(p => p.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && p.EarlyAccessEndsAtUtc <= now)
            .Take(BatchSize)
            .ToListAsync(ct);
        var units = await db.Units
            .Where(u => u.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && u.EarlyAccessEndsAtUtc <= now)
            .Take(BatchSize)
            .ToListAsync(ct);
        var scheduledPosts = await db.Posts
            .Where(p => p.Status == PostStatus.Scheduled && p.ScheduledForUtc <= now)
            .Take(BatchSize)
            .ToListAsync(ct);

        if (projects.Count == 0 && units.Count == 0 && scheduledPosts.Count == 0)
        {
            return 0;
        }

        var announcedProjects = new HashSet<Guid>();
        foreach (var project in projects)
        {
            ReleaseItem(project, project.TenantId);
            announcedProjects.Add(project.Id);
            db.AddOutboxEvent(new ProjectUpdatedEvent(Guid.CreateVersion7(), now, project.Id, "public", 0), project.TenantId);
        }

        // Aggregate expired units per project so 50 expiring units produce ONE notification event, not 50.
        foreach (var group in units.GroupBy(u => new { u.TenantId, u.ProjectId }))
        {
            foreach (var unit in group)
            {
                ReleaseItem(unit, unit.TenantId);
            }

            if (!announcedProjects.Contains(group.Key.ProjectId))
            {
                db.AddOutboxEvent(
                    new ProjectUpdatedEvent(Guid.CreateVersion7(), now, group.Key.ProjectId, "public", group.Count()),
                    group.Key.TenantId);
            }
        }

        foreach (var post in scheduledPosts)
        {
            post.SetStatus(PostStatus.Published, null, now);
            db.AddAuditEntry(clock, new AuditEntry("POST_SCHEDULED_PUBLISHED", nameof(Post), post.Id.ToString(),
                OverrideTenantId: post.TenantId));
            if (post.ProjectId is { } pid)
            {
                db.AddOutboxEvent(new ProjectUpdatedEvent(Guid.CreateVersion7(), now, pid, "post", 0), post.TenantId);
            }
        }

        await db.SaveChangesAsync(ct);
        return projects.Count + units.Count + scheduledPosts.Count;
    }

    private void ReleaseItem(IVisibleItem item, Guid tenantId)
    {
        db.AddAuditEntry(clock, new AuditEntry("EARLY_ACCESS_ENDED", item.GetType().Name, item.Id.ToString(),
            JsonSerializer.Serialize(new { item.VisibilityMode, item.EarlyAccessEndsAtUtc }),
            JsonSerializer.Serialize(new { VisibilityMode = VisibilityMode.Public }),
            OverrideTenantId: tenantId));
        item.SetVisibility(VisibilityMode.Public, null);
    }

    private async Task<int> AcquireAppLockAsync(CancellationToken ct)
    {
        var connection = db.Database.GetDbConnection();
        if (connection.State != ConnectionState.Open)
        {
            await connection.OpenAsync(ct);
        }

        await using var cmd = connection.CreateCommand();
        cmd.Transaction = db.Database.CurrentTransaction?.GetDbTransaction();
        cmd.CommandText = """
            DECLARE @res INT;
            EXEC @res = sp_getapplock @Resource = N'Catalog.EarlyAccessReleaser', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 0;
            SELECT @res;
            """;
        var result = await cmd.ExecuteScalarAsync(ct);
        return Convert.ToInt32(result);
    }
}

public sealed class EarlyAccessWorker(IServiceScopeFactory scopes, ILogger<EarlyAccessWorker> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<EarlyAccessReleaser>().ReleaseDueAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // The database may be restarting, or a developer saved the same row. The next tick tries again.
                logger.LogError(ex, "Ending early access failed");
            }
        }
    }
}

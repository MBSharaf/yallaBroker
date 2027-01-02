using System.Runtime.CompilerServices;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Platform.Infrastructure.Security;

/// <summary>What a saved row makes stale: the answers about one owner, or with <see cref="Everything"/> all of them.</summary>
public readonly record struct StaleAccess(string Kind, Guid Owner)
{
    public static readonly StaleAccess Everything = new(string.Empty, Guid.Empty);
}

/// <summary>
/// Removes answers from the <see cref="AccessCache"/> when the rows behind them are saved. It sits on the DbContext, so new code
/// that changes a user, a session or a permission can not forget it. Bulk updates (ExecuteUpdate) pass it by: do not use them on those rows.
/// </summary>
public sealed class AccessCacheInvalidator(AccessCache cache, Func<EntityEntry, StaleAccess?> staleBy) : SaveChangesInterceptor
{
    private readonly ConditionalWeakTable<DbContext, List<StaleAccess>> _pending = [];

    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        Collect(eventData.Context);
        return result;
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        Collect(eventData.Context);
        return ValueTask.FromResult(result);
    }

    public override int SavedChanges(SaveChangesCompletedEventData eventData, int result)
    {
        Remove(eventData.Context);
        return result;
    }

    public override ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData eventData, int result, CancellationToken cancellationToken = default)
    {
        Remove(eventData.Context);
        return ValueTask.FromResult(result);
    }

    // A save that timed out may have reached the database after all.
    public override void SaveChangesFailed(DbContextErrorEventData eventData) => Remove(eventData.Context);

    public override Task SaveChangesFailedAsync(DbContextErrorEventData eventData, CancellationToken cancellationToken = default)
    {
        Remove(eventData.Context);
        return Task.CompletedTask;
    }

    public override Task SaveChangesCanceledAsync(DbContextEventData eventData, CancellationToken cancellationToken = default)
    {
        Remove(eventData.Context);
        return Task.CompletedTask;
    }

    private void Collect(DbContext? context)
    {
        if (context is null)
        {
            return;
        }

        var stale = context.ChangeTracker.Entries()
            .Where(e => e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)
            .Select(staleBy)
            .OfType<StaleAccess>()
            .Distinct()
            .ToList();
        _pending.AddOrUpdate(context, stale);
    }

    private void Remove(DbContext? context)
    {
        if (context is null || !_pending.TryGetValue(context, out var stale))
        {
            return;
        }

        _pending.Remove(context);
        foreach (var access in stale)
        {
            if (access == StaleAccess.Everything)
            {
                cache.Clear();
                return;
            }

            cache.Remove(access.Kind, access.Owner);
        }
    }
}

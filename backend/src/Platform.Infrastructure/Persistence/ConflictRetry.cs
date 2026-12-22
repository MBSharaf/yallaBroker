using Microsoft.EntityFrameworkCore;

namespace Platform.Infrastructure.Persistence;

public static class ConflictRetry
{
    private const int MaxAttempts = 12;
    private const int MaxDelayStepMs = 25;

    /// <summary>
    /// For rows that several callers change at the same moment in normal use, such as a chat with every message
    /// or a user with every sign-in. The attempt starts again on fresh data instead of refusing the caller.
    /// The attempt must load what it changes, and must have no effect outside the database before it saves.
    /// </summary>
    public static async Task<T> RetryOnConflictAsync<T>(this DbContext db, Func<Task<T>> attempt, CancellationToken ct)
    {
        for (var number = 1; ; number++)
        {
            try
            {
                return await attempt();
            }
            catch (DbUpdateConcurrencyException) when (number < MaxAttempts)
            {
                db.ChangeTracker.Clear();
                await Task.Delay(Random.Shared.Next(1, MaxDelayStepMs * number), ct);
            }
        }
    }
}

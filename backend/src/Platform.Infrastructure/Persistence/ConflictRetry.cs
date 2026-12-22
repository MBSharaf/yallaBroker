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
    /// <param name="uniqueIndex">
    /// The index that refuses the second of two callers who add the same row at once. The next attempt finds that row.
    /// </param>
    public static async Task<T> RetryOnConflictAsync<T>(this DbContext db, Func<Task<T>> attempt, CancellationToken ct, string? uniqueIndex = null)
    {
        for (var number = 1; ; number++)
        {
            try
            {
                return await attempt();
            }
            catch (DbUpdateException ex) when (number < MaxAttempts && (ex is DbUpdateConcurrencyException || IsRefusedBy(uniqueIndex, ex)))
            {
                db.ChangeTracker.Clear();
                await Task.Delay(Random.Shared.Next(1, MaxDelayStepMs * number), ct);
            }
        }
    }

    private static bool IsRefusedBy(string? uniqueIndex, DbUpdateException exception)
        => uniqueIndex is not null && exception.InnerException?.Message.Contains(uniqueIndex, StringComparison.Ordinal) == true;
}

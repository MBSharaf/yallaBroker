using Microsoft.Extensions.Caching.Memory;
using System.Collections.Concurrent;

namespace Platform.Infrastructure.Security;

/// <summary>
/// Keeps the answers that nearly every request asks the database for: is this session still valid, and what may this person do.
/// A change saved by this process removes them at once (see <see cref="AccessCacheInvalidator"/>).
/// Another API process learns of it when the answer expires, so the time is short when there can be more than one.
/// </summary>
public sealed class AccessCache(TimeSpan keepFor) : IDisposable
{
    public const string SecondsSetting = "AccessCache:Seconds";
    private const int MaxGroups = 200_000;

    private readonly MemoryCache _groups = new(new MemoryCacheOptions { SizeLimit = MaxGroups });

    private sealed record Kept(object? Value, DateTimeOffset Until);

    /// <summary>
    /// <paramref name="owner"/> is the person or company whose changes remove the answer.
    /// An answer read while such a change is being saved goes to a group that is already removed, so it is never used again.
    /// </summary>
    public async Task<T?> GetAsync<T>(string kind, Guid owner, Guid key, Func<Task<T?>> load, Func<T, bool>? mayKeep = null)
        where T : class
    {
        if (keepFor <= TimeSpan.Zero)
        {
            return await load();
        }

        var group = _groups.GetOrCreate((kind, owner), entry =>
        {
            entry.Size = 1;
            entry.SlidingExpiration = keepFor * 2;
            return new ConcurrentDictionary<Guid, Kept>();
        })!;
        if (group.TryGetValue(key, out var kept) && kept.Until > DateTimeOffset.UtcNow)
        {
            return (T?)kept.Value;
        }

        var value = await load();
        // "Not allowed" is never kept: the next request must see the moment it changes.
        if (value is not null && (mayKeep is null || mayKeep(value)))
        {
            group[key] = new Kept(value, DateTimeOffset.UtcNow.Add(keepFor));
        }

        return value;
    }

    public void Remove(string kind, Guid owner) => _groups.Remove((kind, owner));

    public void Clear() => _groups.Clear();

    public void Dispose() => _groups.Dispose();
}

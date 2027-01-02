using System.Collections.Concurrent;

namespace Platform.Shared.Security;

/// <summary>
/// Counts the wrong passwords, codes and invitations of each address. 500 colleagues who sign in at nine o'clock are not stopped,
/// while someone who guesses is stopped after a few tries, as before. Every account also locks itself after a few wrong passwords.
/// </summary>
public sealed class FailedSignIns(int perMinute, TimeProvider time)
{
    private const int ManyAddresses = 10_000;
    private static readonly TimeSpan Window = TimeSpan.FromMinutes(1);

    private sealed class Tries(DateTimeOffset since)
    {
        public DateTimeOffset Since { get; } = since;
        public int Count { get; set; }
    }

    private readonly ConcurrentDictionary<string, Tries> _byAddress = new(StringComparer.Ordinal);

    /// <summary>A try counts as wrong until it is proven right, so many tries at the same moment do not slip through together.</summary>
    /// <param name="wait">How long the address has to wait when it may not try.</param>
    /// <returns>Call it with true when the try was right. Null when the address may not try.</returns>
    public Action<bool>? Begin(string address, out TimeSpan wait)
    {
        var now = time.GetUtcNow();
        if (_byAddress.Count > ManyAddresses)
        {
            foreach (var (old, _) in _byAddress.Where(entry => now - entry.Value.Since >= Window))
            {
                _byAddress.TryRemove(old, out _);
            }
        }

        var tries = _byAddress.AddOrUpdate(address, _ => new Tries(now), (_, current) => now - current.Since >= Window ? new Tries(now) : current);
        lock (tries)
        {
            wait = tries.Since + Window - now;
            if (tries.Count >= perMinute)
            {
                return null;
            }

            tries.Count++;
        }

        return wasRight =>
        {
            if (wasRight)
            {
                lock (tries)
                {
                    tries.Count--;
                }
            }
        };
    }
}

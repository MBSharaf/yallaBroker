namespace Platform.Infrastructure.Pricing.Services;

/// <summary>
/// Thread-safe cache epoch for regional pricing catalog entries.
/// Incrementing the epoch invalidates every cached country/audience catalog in O(1)
/// so admin price changes take effect immediately without scanning cache keys.
/// </summary>
public sealed class PricingCacheVersion
{
    private long _version = 1;

    public long Current => Volatile.Read(ref _version);

    public long Invalidate() => Interlocked.Increment(ref _version);
}

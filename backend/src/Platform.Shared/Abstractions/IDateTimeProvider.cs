namespace Platform.Shared.Abstractions;

public interface IDateTimeProvider
{
    DateTime UtcNow { get; }
    DateOnly UtcToday { get; }
}

public sealed class SystemDateTimeProvider(TimeProvider timeProvider) : IDateTimeProvider
{
    /// <summary>Whole milliseconds, as DATETIME2(3) stores them, so a value reads back exactly as it was returned.</summary>
    public DateTime UtcNow
    {
        get
        {
            var now = timeProvider.GetUtcNow().UtcDateTime;
            return now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMillisecond));
        }
    }

    public DateOnly UtcToday => DateOnly.FromDateTime(UtcNow);
}

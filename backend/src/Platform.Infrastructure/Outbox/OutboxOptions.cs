namespace Platform.Infrastructure.Outbox;

/// <summary>Speed and clean-up of the outbox. Every value has a default that fits one API process.</summary>
public sealed class OutboxOptions
{
    public const string SectionName = "Outbox";

    /// <summary>Events read from the database in one query.</summary>
    public int BatchSize { get; set; } = 200;

    /// <summary>Events delivered at the same time by this process. Each one uses its own database connection.</summary>
    public int MaxParallelism { get; set; } = 16;

    /// <summary>The wait before the next look when no work is left.</summary>
    public int IdlePollMilliseconds { get; set; } = 1000;

    /// <summary>Delivered events older than this are deleted. Zero keeps them for good.</summary>
    public int RetentionDays { get; set; } = 7;

    public int CleanupIntervalMinutes { get; set; } = 10;

    /// <summary>Rows deleted by one statement. Stays below the number at which SQL Server locks the whole table.</summary>
    public int CleanupBatchSize { get; set; } = 1000;
}

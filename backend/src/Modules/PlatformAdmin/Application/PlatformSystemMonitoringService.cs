using Hangfire;
using Hangfire.Storage;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Modules.PlatformAdmin.Application;

public interface IPlatformSystemMonitoringService
{
    Task<PlatformSystemHealthDto> GetSystemHealthAsync(CancellationToken ct = default);
    Task<PagedResult<AdminWebhookDeliveryItem>> ListFailedWebhooksAsync(byte? statusFilter, Guid? developerTenantId, int page, int pageSize, CancellationToken ct = default);
    Task<Result<AdminWebhookDeliveryItem>> ReplayWebhookAsync(Guid deliveryId, CancellationToken ct = default);
    Task<PagedResult<AdminAuditLogItemDto>> ListAuditLogsAsync(
        string? search,
        string? action,
        string? entityType,
        ActorType? actorType,
        DateTime? fromUtc,
        DateTime? toUtc,
        int page,
        int pageSize,
        CancellationToken ct = default);
    Task<IReadOnlyList<PlatformSettingDto>> ListSettingsAsync(CancellationToken ct = default);
    Task<Result<PlatformSettingDto>> UpdateSettingAsync(string key, UpdatePlatformSettingRequest request, CancellationToken ct = default);
}

public sealed class PlatformSystemMonitoringService(
    PlatformDbContext platformDb,
    IChatAdminBridge chatBridge,
    IConfiguration configuration,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IPlatformSystemMonitoringService
{
    public async Task<PlatformSystemHealthDto> GetSystemHealthAsync(CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        bool dbHealthy;
        try
        {
            dbHealthy = await platformDb.Database.CanConnectAsync(ct);
        }
        catch
        {
            dbHealthy = false;
        }

        var since24h = now.AddHours(-24);
        var outboxStats = await platformDb.OutboxMessages.AsNoTracking()
            .GroupBy(m => m.Status)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.Key, g => g.Count, ct);

        var pending = outboxStats.GetValueOrDefault(OutboxMessageStatus.Pending) + outboxStats.GetValueOrDefault(OutboxMessageStatus.Processing);
        var failed = outboxStats.GetValueOrDefault(OutboxMessageStatus.Failed);
        var deadLetter = outboxStats.GetValueOrDefault(OutboxMessageStatus.DeadLetter);
        // The last retry comes within a few hours, so an event processed today happened yesterday at the earliest. The index knows that time.
        var processed24h = await platformDb.OutboxMessages.AsNoTracking()
            .CountAsync(m => m.Status == OutboxMessageStatus.Processed && m.OccurredAtUtc >= since24h.AddDays(-1) && m.ProcessedAtUtc >= since24h, ct);

        var chatMetrics = await chatBridge.GetChatPlatformMetricsAsync(ct);

        var useSqlite = configuration.GetValue<bool>("Testing:UseSqlite");
        var hangfireEnabled = !useSqlite && configuration.GetValue("Hangfire:Enabled", defaultValue: true);
        var recurringJobs = ReadRecurringJobs(hangfireEnabled);

        var overall = !dbHealthy
            ? "Unhealthy"
            : (deadLetter > 0 || chatMetrics.FailedWebhooksDlqCount > 0 ? "Degraded" : "Healthy");

        var dbProvider = platformDb.Database.IsSqlServer() ? "SQL Server (RLS Enabled)" : "SQLite (Test Mode)";
        var storageProvider = configuration["STORAGE_PROVIDER"] ?? "Local";

        return new PlatformSystemHealthDto(
            OverallStatus: overall,
            DatabaseHealthy: dbHealthy,
            DatabaseProvider: dbProvider,
            StorageProvider: storageProvider,
            HangfireEnabled: hangfireEnabled,
            PendingOutboxMessages: pending,
            FailedOutboxMessages: failed,
            DeadLetterOutboxMessages: deadLetter,
            ProcessedOutboxLast24h: processed24h,
            FailedWebhooksDlqCount: chatMetrics.FailedWebhooksDlqCount,
            RetryingWebhooksCount: chatMetrics.RetryingWebhooksCount,
            TotalWebhookDeliveries: chatMetrics.TotalWebhookDeliveries,
            RecurringJobs: recurringJobs,
            ServerUtcNow: now);
    }

    public Task<PagedResult<AdminWebhookDeliveryItem>> ListFailedWebhooksAsync(
        byte? statusFilter,
        Guid? developerTenantId,
        int page,
        int pageSize,
        CancellationToken ct = default)
        => chatBridge.ListFailedWebhookDeliveriesAsync(statusFilter, developerTenantId, page, pageSize, ct);

    public async Task<Result<AdminWebhookDeliveryItem>> ReplayWebhookAsync(Guid deliveryId, CancellationToken ct = default)
    {
        var replayed = await chatBridge.ReplayWebhookDeliveryAsync(deliveryId, ct);
        if (replayed.IsFailure)
        {
            return replayed.Error;
        }

        platformDb.AddAuditEntry(clock, new AuditEntry(
            "System.WebhookDlqReplayed",
            "WebhookDelivery",
            deliveryId.ToString(),
            NewValuesJson: AuditJson.Serialize(new
            {
                replayed.Value.DeveloperTenantId,
                replayed.Value.EventType,
                replayed.Value.Status,
                replayed.Value.ReplayedCount
            })));
        await platformDb.SaveChangesAsync(ct);

        return replayed;
    }

    public async Task<PagedResult<AdminAuditLogItemDto>> ListAuditLogsAsync(
        string? search,
        string? action,
        string? entityType,
        ActorType? actorType,
        DateTime? fromUtc,
        DateTime? toUtc,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = platformDb.AuditLogs.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(action))
        {
            var term = action.Trim();
            query = query.Where(a => a.Action.Contains(term));
        }

        if (!string.IsNullOrWhiteSpace(entityType))
        {
            var term = entityType.Trim();
            query = query.Where(a => a.EntityType.Contains(term));
        }

        if (actorType.HasValue)
        {
            query = query.Where(a => a.ActorType == actorType.Value);
        }

        if (fromUtc.HasValue)
        {
            query = query.Where(a => a.TimestampUtc >= fromUtc.Value);
        }

        if (toUtc.HasValue)
        {
            query = query.Where(a => a.TimestampUtc <= toUtc.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(a =>
                a.Action.Contains(term)
                || a.EntityType.Contains(term)
                || a.EntityId.Contains(term)
                || a.CorrelationId.Contains(term));
        }

        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(a => a.TimestampUtc)
            .ThenByDescending(a => a.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new AdminAuditLogItemDto(
                a.Id,
                a.UserId,
                a.TenantId,
                a.ActorType,
                a.Action,
                a.EntityType,
                a.EntityId,
                a.PreviousValuesJson,
                a.NewValuesJson,
                a.TimestampUtc,
                a.IpAddress,
                a.CorrelationId,
                a.OperationResult))
            .ToListAsync(ct);

        return new PagedResult<AdminAuditLogItemDto>(items, total, page, pageSize);
    }

    public async Task<IReadOnlyList<PlatformSettingDto>> ListSettingsAsync(CancellationToken ct = default)
    {
        return await platformDb.PlatformSettings.AsNoTracking()
            .OrderBy(s => s.Key)
            .Select(s => new PlatformSettingDto(s.Key, s.Value, s.Description, s.UpdatedAtUtc, s.UpdatedByUserId))
            .ToListAsync(ct);
    }

    public async Task<Result<PlatformSettingDto>> UpdateSettingAsync(
        string key,
        UpdatePlatformSettingRequest request,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(key))
        {
            return PlatformAdminErrors.SettingNotFound;
        }

        var trimmedKey = key.Trim();
        var trimmedValue = request.Value.Trim();

        // Validate domain-specific numeric governance limits cleanly
        if (string.Equals(trimmedKey, PlatformSettingKeys.DailySponsoredPushLimit, StringComparison.OrdinalIgnoreCase))
        {
            if (!int.TryParse(trimmedValue, out var limit) || limit < 1 || limit > 10)
            {
                return Error.Validation("INVALID_ANTI_SPAM_LIMIT", "Daily Sponsored Push Limit must be an integer between 1 and 10.");
            }
        }
        else if (string.Equals(trimmedKey, PlatformSettingKeys.DefaultEarlyAccessHours, StringComparison.OrdinalIgnoreCase))
        {
            if (!int.TryParse(trimmedValue, out var hours) || hours < 1 || hours > 168)
            {
                return Error.Validation("INVALID_EARLY_ACCESS_HOURS", "Default Early Access Hours must be an integer between 1 and 168.");
            }
        }

        var now = clock.UtcNow;
        var setting = await platformDb.PlatformSettings.FirstOrDefaultAsync(s => s.Key == trimmedKey, ct);
        string? previousValue = setting?.Value;

        if (setting is null)
        {
            setting = PlatformSetting.Create(
                trimmedKey,
                trimmedValue,
                request.Description ?? "Custom platform configuration setting.",
                now,
                tenantContext.UserId);
            platformDb.PlatformSettings.Add(setting);
        }
        else
        {
            setting.UpdateValue(trimmedValue, now, tenantContext.UserId);
        }

        platformDb.AddAuditEntry(clock, new AuditEntry(
            "System.PlatformSettingUpdated",
            nameof(PlatformSetting),
            setting.Key,
            PreviousValuesJson: previousValue is null ? null : AuditJson.Serialize(new { Value = previousValue }),
            NewValuesJson: AuditJson.Serialize(new { setting.Value })));

        await platformDb.SaveChangesAsync(ct);

        return new PlatformSettingDto(setting.Key, setting.Value, setting.Description, setting.UpdatedAtUtc, setting.UpdatedByUserId);
    }

    private static IReadOnlyList<RecurringJobStatusDto> ReadRecurringJobs(bool hangfireEnabled)
    {
        if (hangfireEnabled)
        {
            try
            {
                using var connection = JobStorage.Current.GetConnection();
                var jobs = connection.GetRecurringJobs();
                if (jobs.Count > 0)
                {
                    return jobs
                        .OrderBy(j => j.Id)
                        .Select(j => new RecurringJobStatusDto(
                            j.Id,
                            j.Cron ?? "* * * * *",
                            j.LastExecution,
                            j.NextExecution,
                            j.LastJobState ?? "Scheduled"))
                        .ToList();
                }
            }
            catch
            {
                // Fall back to registered job inventory below if Hangfire storage is still warming up.
            }
        }

        return
        [
            new("catalog-release-early-access", "* * * * *", null, null, hangfireEnabled ? "Registered" : "LocalWorker"),
            new("marketplace-expire-sponsored-campaigns", "* * * * *", null, null, hangfireEnabled ? "Registered" : "LocalWorker"),
            new("chat-process-webhook-retries", "* * * * *", null, null, hangfireEnabled ? "Registered" : "LocalWorker")
        ];
    }
}

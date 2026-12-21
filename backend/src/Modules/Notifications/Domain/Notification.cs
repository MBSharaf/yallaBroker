namespace Platform.Modules.Notifications.Domain;

/// <summary>
/// Persisted in-app notification row for an authenticated user (Brokerage, Developer, or Platform Admin).
/// Enforces per-user + per-tenant isolation via EF Core Global Query Filter and SQL Server RLS.
/// </summary>
public sealed class Notification
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid? TenantId { get; private set; }
    public Guid RecipientUserId { get; private set; }
    public NotificationType Type { get; private set; }
    public NotificationPriority Priority { get; private set; }
    public string TitleEn { get; private set; } = string.Empty;
    public string TitleAr { get; private set; } = string.Empty;
    public string BodyEn { get; private set; } = string.Empty;
    public string BodyAr { get; private set; } = string.Empty;
    public string DeepLink { get; private set; } = string.Empty;
    public string? EntityType { get; private set; }
    public Guid? EntityId { get; private set; }
    public Guid? SourceDeveloperTenantId { get; private set; }
    public bool IsRead { get; private set; }
    public DateTime? ReadAtUtc { get; private set; }
    public DateTime CreatedAtUtc { get; private set; }
    public string? DeduplicationKey { get; private set; }

    private Notification() { }

    public static Notification Create(
        Guid? tenantId,
        Guid recipientUserId,
        NotificationType type,
        NotificationPriority priority,
        string titleEn,
        string titleAr,
        string bodyEn,
        string bodyAr,
        string deepLink,
        string? entityType,
        Guid? entityId,
        Guid? sourceDeveloperTenantId,
        DateTime utcNow,
        string? deduplicationKey = null) => new()
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            RecipientUserId = recipientUserId,
            Type = type,
            Priority = priority,
            TitleEn = Truncate(titleEn, 200),
            TitleAr = Truncate(titleAr, 200),
            BodyEn = Truncate(bodyEn, 1000),
            BodyAr = Truncate(bodyAr, 1000),
            DeepLink = Truncate(deepLink, 500),
            EntityType = entityType is null ? null : Truncate(entityType, 60),
            EntityId = entityId,
            SourceDeveloperTenantId = sourceDeveloperTenantId,
            IsRead = false,
            CreatedAtUtc = utcNow,
            DeduplicationKey = deduplicationKey is null ? null : Truncate(deduplicationKey, 160)
        };

    public bool MarkRead(DateTime utcNow)
    {
        if (IsRead)
        {
            return false;
        }

        IsRead = true;
        ReadAtUtc = utcNow;
        return true;
    }

    private static string Truncate(string value, int maxLength)
        => value.Length <= maxLength ? value : value[..maxLength];
}

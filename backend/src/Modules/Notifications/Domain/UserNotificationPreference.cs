namespace Platform.Modules.Notifications.Domain;

/// <summary>
/// Per-user delivery preferences for each notification event type.
/// Defaults when absent: InAppEnabled = true, PushEnabled = true, EmailEnabled = false.
/// </summary>
public sealed class UserNotificationPreference
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid? TenantId { get; private set; }
    public Guid UserId { get; private set; }
    public NotificationType NotificationType { get; private set; }
    public bool InAppEnabled { get; private set; } = true;
    public bool PushEnabled { get; private set; } = true;
    public bool EmailEnabled { get; private set; }
    public DateTime UpdatedAtUtc { get; private set; }

    private UserNotificationPreference() { }

    public static UserNotificationPreference Create(
        Guid? tenantId,
        Guid userId,
        NotificationType notificationType,
        bool inAppEnabled,
        bool pushEnabled,
        bool emailEnabled,
        DateTime utcNow) => new()
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            UserId = userId,
            NotificationType = notificationType,
            InAppEnabled = inAppEnabled,
            PushEnabled = pushEnabled,
            EmailEnabled = emailEnabled,
            UpdatedAtUtc = utcNow
        };

    public void Update(bool inAppEnabled, bool pushEnabled, bool emailEnabled, DateTime utcNow)
    {
        InAppEnabled = inAppEnabled;
        PushEnabled = pushEnabled;
        EmailEnabled = emailEnabled;
        UpdatedAtUtc = utcNow;
    }
}

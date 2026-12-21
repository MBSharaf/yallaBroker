namespace Platform.Modules.Notifications.Domain;

/// <summary>
/// Mobile/Web push token (Expo Push Token / FCM / APNs / WebPush) registered by an authenticated device.
/// Revoked immediately on logout, remote session termination, or employee deactivation/deletion.
/// </summary>
public sealed class PushDeviceToken
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid? TenantId { get; private set; }
    public Guid UserId { get; private set; }
    public PushPlatform Platform { get; private set; }
    public string Token { get; private set; } = string.Empty;
    public string? DeviceId { get; private set; }
    public string? AppVersion { get; private set; }
    public bool IsActive { get; private set; } = true;
    public DateTime RegisteredAtUtc { get; private set; }
    public DateTime LastSeenAtUtc { get; private set; }
    public DateTime? RevokedAtUtc { get; private set; }

    private PushDeviceToken() { }

    public static PushDeviceToken Create(
        Guid? tenantId,
        Guid userId,
        PushPlatform platform,
        string token,
        string? deviceId,
        string? appVersion,
        DateTime utcNow) => new()
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            UserId = userId,
            Platform = platform,
            Token = token.Trim(),
            DeviceId = string.IsNullOrWhiteSpace(deviceId) ? null : deviceId.Trim(),
            AppVersion = string.IsNullOrWhiteSpace(appVersion) ? null : appVersion.Trim(),
            IsActive = true,
            RegisteredAtUtc = utcNow,
            LastSeenAtUtc = utcNow
        };

    public void ReassignOrRefresh(
        Guid? tenantId,
        Guid userId,
        PushPlatform platform,
        string? deviceId,
        string? appVersion,
        DateTime utcNow)
    {
        TenantId = tenantId;
        UserId = userId;
        Platform = platform;
        DeviceId = string.IsNullOrWhiteSpace(deviceId) ? null : deviceId.Trim();
        AppVersion = string.IsNullOrWhiteSpace(appVersion) ? null : appVersion.Trim();
        IsActive = true;
        LastSeenAtUtc = utcNow;
        RevokedAtUtc = null;
    }

    public void Revoke(DateTime utcNow)
    {
        if (!IsActive)
        {
            return;
        }

        IsActive = false;
        RevokedAtUtc = utcNow;
    }
}

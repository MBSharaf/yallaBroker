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

    /// <summary>"ar" or "en": the language of the app on this phone. Arabic until the phone says otherwise.</summary>
    public string Language { get; private set; } = DefaultLanguage;
    public bool IsActive { get; private set; } = true;
    public DateTime RegisteredAtUtc { get; private set; }
    public DateTime LastSeenAtUtc { get; private set; }
    public DateTime? RevokedAtUtc { get; private set; }

    public const string DefaultLanguage = "ar";

    /// <summary>
    /// The app registers again at every start. A phone that was quiet for as long as a session lives (Auth:MobileRefreshTokenDays)
    /// is signed out, also when it could not tell us, so it must not receive the messages of that account.
    /// </summary>
    public static readonly TimeSpan QuietLimit = TimeSpan.FromDays(30);

    private PushDeviceToken() { }

    public static PushDeviceToken Create(
        Guid? tenantId,
        Guid userId,
        PushPlatform platform,
        string token,
        string? deviceId,
        string? appVersion,
        DateTime utcNow,
        string? language = null) => new()
        {
            Id = Guid.CreateVersion7(),
            TenantId = tenantId,
            UserId = userId,
            Platform = platform,
            Token = token.Trim(),
            DeviceId = string.IsNullOrWhiteSpace(deviceId) ? null : deviceId.Trim(),
            AppVersion = string.IsNullOrWhiteSpace(appVersion) ? null : appVersion.Trim(),
            Language = language ?? DefaultLanguage,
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
        DateTime utcNow,
        string? language = null)
    {
        TenantId = tenantId;
        UserId = userId;
        Platform = platform;
        DeviceId = string.IsNullOrWhiteSpace(deviceId) ? null : deviceId.Trim();
        AppVersion = string.IsNullOrWhiteSpace(appVersion) ? null : appVersion.Trim();
        Language = language ?? Language;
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

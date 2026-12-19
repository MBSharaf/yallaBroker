using Platform.Shared.Entities;

namespace Platform.Modules.Identity.Domain;

public sealed class UserDevice : BaseEntity
{
    public Guid UserId { get; private set; }
    public Guid? TenantId { get; private set; }
    public string DeviceIdentifier { get; private set; } = string.Empty;
    public string ClientPlatform { get; private set; } = "web";
    public string DeviceName { get; private set; } = string.Empty;
    public string? UserAgent { get; private set; }
    public string? LastIpAddress { get; private set; }
    public DateTime LastSeenAtUtc { get; private set; }
    public bool IsRevoked { get; private set; }
    public DateTime? RevokedAtUtc { get; private set; }

    public User? User { get; private set; }

    private UserDevice() { }

    public static UserDevice Create(
        Guid userId,
        Guid? tenantId,
        string deviceIdentifier,
        string clientPlatform,
        string deviceName,
        string? userAgent,
        string? ipAddress,
        DateTime utcNow) => new()
        {
            UserId = userId,
            TenantId = tenantId,
            DeviceIdentifier = deviceIdentifier.Trim(),
            ClientPlatform = NormalizePlatform(clientPlatform),
            DeviceName = string.IsNullOrWhiteSpace(deviceName) ? NormalizePlatform(clientPlatform) : deviceName.Trim(),
            UserAgent = Truncate(userAgent, 500),
            LastIpAddress = Truncate(ipAddress, 64),
            LastSeenAtUtc = utcNow,
            IsRevoked = false
        };

    public void Touch(string? deviceName, string? userAgent, string? ipAddress, DateTime utcNow)
    {
        if (!string.IsNullOrWhiteSpace(deviceName))
        {
            DeviceName = deviceName.Trim();
        }

        UserAgent = Truncate(userAgent, 500);
        LastIpAddress = Truncate(ipAddress, 64);
        LastSeenAtUtc = utcNow;
        IsRevoked = false;
        RevokedAtUtc = null;
    }

    public void Revoke(DateTime utcNow)
    {
        IsRevoked = true;
        RevokedAtUtc = utcNow;
    }

    public static string NormalizePlatform(string? platform)
    {
        var normalized = (platform ?? "web").Trim().ToLowerInvariant();
        return normalized is "ios" or "android" or "web" ? normalized : "web";
    }

    private static string? Truncate(string? value, int maxLen)
        => string.IsNullOrWhiteSpace(value) ? null : value.Length <= maxLen ? value.Trim() : value[..maxLen];
}

public sealed class RefreshToken
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid UserId { get; private set; }
    public Guid? TenantId { get; private set; }
    public Guid DeviceId { get; private set; }
    public Guid TokenFamilyId { get; private set; }
    public string TokenHash { get; private set; } = string.Empty;
    public DateTime CreatedAtUtc { get; private set; }
    public DateTime ExpiresAtUtc { get; private set; }
    public DateTime? RevokedAtUtc { get; private set; }
    public string? RevokedReason { get; private set; }
    public Guid? ReplacedByTokenId { get; private set; }
    public string? CreatedByIp { get; private set; }

    public User? User { get; private set; }
    public UserDevice? Device { get; private set; }

    private RefreshToken() { }

    public static RefreshToken Create(
        Guid userId,
        Guid? tenantId,
        Guid deviceId,
        Guid tokenFamilyId,
        string tokenHash,
        DateTime createdAtUtc,
        DateTime expiresAtUtc,
        string? ipAddress) => new()
        {
            UserId = userId,
            TenantId = tenantId,
            DeviceId = deviceId,
            TokenFamilyId = tokenFamilyId,
            TokenHash = tokenHash,
            CreatedAtUtc = createdAtUtc,
            ExpiresAtUtc = expiresAtUtc,
            CreatedByIp = ipAddress
        };

    public bool IsRevoked => RevokedAtUtc.HasValue;
    public bool IsExpired(DateTime utcNow) => ExpiresAtUtc <= utcNow;
    public bool IsActive(DateTime utcNow) => !IsRevoked && !IsExpired(utcNow);

    public void Revoke(DateTime utcNow, string reason, Guid? replacedByTokenId = null)
    {
        if (!RevokedAtUtc.HasValue)
        {
            RevokedAtUtc = utcNow;
            RevokedReason = reason;
            ReplacedByTokenId = replacedByTokenId;
        }
    }
}

public enum LoginOutcome : byte
{
    Success = 1,
    InvalidCredentials = 2,
    AccountLocked = 3,
    CompanySuspended = 4,
    AccountDisabled = 5,
    MfaRequired = 6,
    MfaFailed = 7,
    UserNotFound = 8
}

public sealed class LoginActivity
{
    public long Id { get; private set; }
    public Guid? UserId { get; private set; }
    public Guid? TenantId { get; private set; }
    public string EmailAttempted { get; private set; } = string.Empty;
    public string ClientPlatform { get; private set; } = "web";
    public string? DeviceIdentifier { get; private set; }
    public string? IpAddress { get; private set; }
    public string? UserAgent { get; private set; }
    public LoginOutcome Outcome { get; private set; }
    public DateTime OccurredAtUtc { get; private set; }

    private LoginActivity() { }

    public static LoginActivity Record(
        Guid? userId,
        Guid? tenantId,
        string emailAttempted,
        string clientPlatform,
        string? deviceIdentifier,
        string? ipAddress,
        string? userAgent,
        LoginOutcome outcome,
        DateTime occurredAtUtc) => new()
        {
            UserId = userId,
            TenantId = tenantId,
            EmailAttempted = emailAttempted.Trim().ToLowerInvariant(),
            ClientPlatform = UserDevice.NormalizePlatform(clientPlatform),
            DeviceIdentifier = string.IsNullOrWhiteSpace(deviceIdentifier) ? null : deviceIdentifier.Trim(),
            IpAddress = ipAddress,
            UserAgent = userAgent is null ? null : (userAgent.Length <= 500 ? userAgent : userAgent[..500]),
            Outcome = outcome,
            OccurredAtUtc = occurredAtUtc
        };
}

public enum UserActionTokenPurpose : byte
{
    EmailVerification = 1,
    PasswordReset = 2
}

public sealed class UserActionToken
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid UserId { get; private set; }
    public Guid? TenantId { get; private set; }
    public UserActionTokenPurpose Purpose { get; private set; }
    public string TokenHash { get; private set; } = string.Empty;
    public DateTime CreatedAtUtc { get; private set; }
    public DateTime ExpiresAtUtc { get; private set; }
    public DateTime? ConsumedAtUtc { get; private set; }

    public User? User { get; private set; }

    private UserActionToken() { }

    public static UserActionToken Create(
        Guid userId,
        Guid? tenantId,
        UserActionTokenPurpose purpose,
        string tokenHash,
        DateTime createdAtUtc,
        DateTime expiresAtUtc) => new()
        {
            UserId = userId,
            TenantId = tenantId,
            Purpose = purpose,
            TokenHash = tokenHash,
            CreatedAtUtc = createdAtUtc,
            ExpiresAtUtc = expiresAtUtc
        };

    public bool IsUsable(DateTime utcNow) => !ConsumedAtUtc.HasValue && ExpiresAtUtc > utcNow;

    public void MarkConsumed(DateTime utcNow)
    {
        ConsumedAtUtc = utcNow;
    }
}

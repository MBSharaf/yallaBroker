using Platform.Shared.Entities;

namespace Platform.Modules.Identity.Domain;

public enum UserStatus : byte
{
    Active = 1,
    Deactivated = 2,
    Deleted = 3,

    /// <summary>Stopped by the platform team. The company cannot undo it.</summary>
    Blocked = 4
}

public sealed class User : BaseEntity, IHasRowVersion
{
    public string Email { get; private set; } = string.Empty;
    public string NormalizedEmail { get; private set; } = string.Empty;
    public string FullName { get; private set; } = string.Empty;
    public string? PhoneNumber { get; private set; }
    public string PasswordHash { get; private set; } = string.Empty;
    public Guid? CompanyId { get; private set; }
    public bool IsPlatformUser { get; private set; }
    public bool IsCompanyOwner { get; private set; }
    public string? PlatformRole { get; private set; }
    public bool EmailConfirmed { get; private set; }
    public bool MfaEnabled { get; private set; }
    public string? MfaSecretProtected { get; private set; }
    public string? MfaPendingSecretProtected { get; private set; }
    public string SecurityStamp { get; private set; } = Guid.CreateVersion7().ToString("N");
    public int FailedLoginCount { get; private set; }
    public DateTime? LockoutEndUtc { get; private set; }
    public UserStatus Status { get; private set; } = UserStatus.Active;
    public DateTime? LastLoginAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    public Company? Company { get; private set; }

    private User() { }

    public static User CreateCompanyOwner(
        Guid companyId,
        string email,
        string fullName,
        string? phoneNumber,
        string passwordHash)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(email);
        ArgumentException.ThrowIfNullOrWhiteSpace(fullName);
        ArgumentException.ThrowIfNullOrWhiteSpace(passwordHash);

        var trimmedEmail = email.Trim();
        return new User
        {
            Email = trimmedEmail,
            NormalizedEmail = trimmedEmail.ToUpperInvariant(),
            FullName = fullName.Trim(),
            PhoneNumber = string.IsNullOrWhiteSpace(phoneNumber) ? null : phoneNumber.Trim(),
            PasswordHash = passwordHash,
            CompanyId = companyId,
            IsPlatformUser = false,
            IsCompanyOwner = true,
            EmailConfirmed = false,
            Status = UserStatus.Active,
            SecurityStamp = Guid.CreateVersion7().ToString("N")
        };
    }

    public static User CreateCompanyEmployee(
        Guid companyId,
        string email,
        string fullName,
        string? phoneNumber,
        string passwordHash)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(email);
        ArgumentException.ThrowIfNullOrWhiteSpace(fullName);
        ArgumentException.ThrowIfNullOrWhiteSpace(passwordHash);

        var trimmedEmail = email.Trim();
        return new User
        {
            Email = trimmedEmail,
            NormalizedEmail = trimmedEmail.ToUpperInvariant(),
            FullName = fullName.Trim(),
            PhoneNumber = string.IsNullOrWhiteSpace(phoneNumber) ? null : phoneNumber.Trim(),
            PasswordHash = passwordHash,
            CompanyId = companyId,
            IsPlatformUser = false,
            IsCompanyOwner = false,
            EmailConfirmed = true, // Verified via single-use company invitation token
            Status = UserStatus.Active,
            SecurityStamp = Guid.CreateVersion7().ToString("N")
        };
    }

    public static User CreatePlatformAdmin(
        string email,
        string fullName,
        string platformRole,
        string passwordHash,
        bool emailConfirmed = true)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(email);
        ArgumentException.ThrowIfNullOrWhiteSpace(fullName);
        ArgumentException.ThrowIfNullOrWhiteSpace(platformRole);
        ArgumentException.ThrowIfNullOrWhiteSpace(passwordHash);

        var trimmedEmail = email.Trim();
        return new User
        {
            Email = trimmedEmail,
            NormalizedEmail = trimmedEmail.ToUpperInvariant(),
            FullName = fullName.Trim(),
            PasswordHash = passwordHash,
            CompanyId = null,
            IsPlatformUser = true,
            IsCompanyOwner = false,
            PlatformRole = platformRole.Trim(),
            EmailConfirmed = emailConfirmed,
            Status = UserStatus.Active,
            SecurityStamp = Guid.CreateVersion7().ToString("N")
        };
    }

    public bool IsLockedOut(DateTime utcNow) => LockoutEndUtc.HasValue && LockoutEndUtc.Value > utcNow;

    public bool RecordFailedLogin(DateTime utcNow, int maxAttempts = 5, int lockoutMinutes = 15)
    {
        if (LockoutEndUtc.HasValue && LockoutEndUtc.Value <= utcNow)
        {
            FailedLoginCount = 0;
            LockoutEndUtc = null;
        }

        FailedLoginCount++;
        if (FailedLoginCount >= maxAttempts)
        {
            LockoutEndUtc = utcNow.AddMinutes(lockoutMinutes);
            return true;
        }

        return false;
    }

    public void RecordSuccessfulLogin(DateTime utcNow)
    {
        FailedLoginCount = 0;
        LockoutEndUtc = null;
        LastLoginAtUtc = utcNow;
    }

    public void ConfirmEmail()
    {
        EmailConfirmed = true;
    }

    public void ChangePassword(string newPasswordHash)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(newPasswordHash);
        PasswordHash = newPasswordHash;
        FailedLoginCount = 0;
        LockoutEndUtc = null;
        RotateSecurityStamp();
    }

    public void BeginMfaSetup(string protectedSecret)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(protectedSecret);
        MfaPendingSecretProtected = protectedSecret;
    }

    public void ConfirmMfaSetup()
    {
        if (string.IsNullOrWhiteSpace(MfaPendingSecretProtected))
        {
            throw new InvalidOperationException("No pending MFA setup found.");
        }

        MfaSecretProtected = MfaPendingSecretProtected;
        MfaPendingSecretProtected = null;
        MfaEnabled = true;
        RotateSecurityStamp();
    }

    public void DisableMfa()
    {
        MfaEnabled = false;
        MfaSecretProtected = null;
        MfaPendingSecretProtected = null;
        RotateSecurityStamp();
    }

    public void RotateSecurityStamp()
    {
        SecurityStamp = Guid.CreateVersion7().ToString("N");
    }

    public void UpdatePlatformRole(string platformRole)
    {
        if (!IsPlatformUser)
        {
            throw new InvalidOperationException("Platform role can only be updated on platform administrator accounts.");
        }

        ArgumentException.ThrowIfNullOrWhiteSpace(platformRole);
        PlatformRole = platformRole.Trim();
        RotateSecurityStamp();
    }

    public void Deactivate()
    {
        if (Status != UserStatus.Blocked)
        {
            Status = UserStatus.Deactivated;
        }

        RotateSecurityStamp();
    }

    public void Reactivate()
    {
        if (Status != UserStatus.Blocked)
        {
            Status = UserStatus.Active;
        }
    }

    public void Block()
    {
        Status = UserStatus.Blocked;
        RotateSecurityStamp();
    }

    public void Unblock()
    {
        if (Status == UserStatus.Blocked)
        {
            Status = UserStatus.Active;
        }
    }

    public void MarkDeleted(DateTime utcNow, Guid? deletedByUserId)
    {
        Status = UserStatus.Deleted;
        IsDeleted = true;
        DeletedAtUtc = utcNow;
        DeletedByUserId = deletedByUserId;
        RotateSecurityStamp();
    }
}

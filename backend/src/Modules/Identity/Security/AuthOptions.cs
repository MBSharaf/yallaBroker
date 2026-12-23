namespace Platform.Modules.Identity.Security;

public sealed class AuthOptions
{
    public const string SectionName = "Auth";

    public string Issuer { get; set; } = "RealEstateB2B.Api";
    public string Audience { get; set; } = "RealEstateB2B.Clients";
    public string SigningKey { get; set; } = string.Empty;
    public int AccessTokenMinutes { get; set; } = 15;
    public int MfaChallengeMinutes { get; set; } = 5;
    public int WebRefreshTokenDays { get; set; } = 14;
    public int MobileRefreshTokenDays { get; set; } = 30;
    public int MaxFailedLoginAttempts { get; set; } = 5;
    public int LockoutMinutes { get; set; } = 15;
    /// <summary>A platform admin without two-step sign-in can only set it up. Turning this off is for automated tests.</summary>
    public bool RequireAdminMfa { get; set; } = true;
    public int EmailVerificationHours { get; set; } = 24;
    public int PasswordResetMinutes { get; set; } = 30;
    public int PresignedUrlMinutes { get; set; } = 10;
    public string StorageEndpoint { get; set; } = "http://localhost:9000";
    public string StorageBucket { get; set; } = "real-estate-private";
    public string StorageAccessKey { get; set; } = string.Empty;
    public string StorageSecretKey { get; set; } = string.Empty;
    public string StorageRegion { get; set; } = "us-east-1";

    /// <summary>Used only by the Development disk provider.</summary>
    public string LocalStorageFolder { get; set; } = Path.Combine("App_Data", "storage");
    public bool RequireHttpsCookies { get; set; } = true;
}

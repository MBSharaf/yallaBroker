namespace Platform.Shared.Security;

public static class SqlSessionContextKeys
{
    public const string TenantId = "TenantId";
    public const string UserId = "UserId";
    public const string CompanyType = "CompanyType";
    public const string IsPlatformVip = "IsPlatformVip";
    public const string IsSystemBypass = "IsSystemBypass";
}

public static class PlatformHeaderNames
{
    public const string CorrelationId = "X-Correlation-Id";
    public const string IdempotencyKey = "Idempotency-Key";
    public const string ClientPlatform = "X-Client-Platform";
    public const string DeviceId = "X-Device-Id";
    public const string CsrfToken = "X-CSRF-TOKEN";
    public const string CloudflareCountry = "CF-IPCountry";
    public const string TestCountry = "X-Test-Country";
}

public static class PlatformCookieNames
{
    public const string AccessToken = "app_auth";
    public const string RefreshToken = "app_refresh";
    public const string CsrfToken = "XSRF-TOKEN";
}

public static class RateLimitPolicies
{
    public const string Default = "default";

    /// <summary>Tighter limit for endpoints that accept passwords, codes or one-time tokens.</summary>
    public const string Credentials = "credentials";

    /// <summary>
    /// For signing in and accepting an invitation. A whole office shares one address, so the number of tries is wide
    /// and <see cref="FailedSignIns"/> counts the wrong ones.
    /// </summary>
    public const string SignIn = "sign-in";

    /// <summary>For the signed calls of the AI agents. One server may answer the chats of every developer, so the address says little.</summary>
    public const string AiAgents = "ai-agents";
}

public static class PlatformSettingKeys
{
    public const string DailySponsoredPushLimit = "LaunchBoost.DailySponsoredPushLimit";
    public const string DefaultEarlyAccessHours = "DualVip.DefaultEarlyAccessHours";
}

public static class PlatformClaimTypes
{
    public const string TenantId = "tenant_id";
    public const string CompanyType = "company_type";
    public const string CompanyStatus = "company_status";
    public const string IsPlatformVip = "is_platform_vip";
    public const string ActorType = "actor_type";
    public const string SecurityStamp = "security_stamp";
    public const string SessionId = "sid";
    public const string DeviceId = "device_id";
    public const string IsCompanyOwner = "is_company_owner";
    public const string Permission = "perm";

    /// <summary>Set from the database on every request of a platform admin who still has to turn on two-step sign-in.</summary>
    public const string AdminMfaMissing = "admin_mfa_missing";
}

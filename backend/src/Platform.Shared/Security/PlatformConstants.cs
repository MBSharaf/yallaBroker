namespace Platform.Shared.Security;

public static class SqlSessionContextKeys
{
    public const string TenantId = "TenantId";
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
    public const string IsPlatformVip = "is_platform_vip";
    public const string ActorType = "actor_type";
    public const string SecurityStamp = "security_stamp";
}

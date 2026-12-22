namespace Platform.Shared.Contracts;

public sealed record AudienceRecipient(
    Guid UserId,
    Guid? TenantId,
    bool IsPlatformVip);

/// <summary>
/// Read-only audience queries owned by Identity so Notifications never reads IdentityDbContext directly.
/// </summary>
public interface INotificationAudienceDirectory
{
    Task<IReadOnlyList<AudienceRecipient>> GetActiveUsersByCompaniesAsync(
        IReadOnlyCollection<Guid> companyIds,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<AudienceRecipient>> GetAllApprovedBrokerageUsersAsync(
        bool vipOnly,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<AudienceRecipient>> GetAllApprovedCompanyUsersAsync(
        Platform.Shared.Abstractions.CompanyType? companyTypeFilter = null,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<AudienceRecipient>> GetCompanyOwnerUsersAsync(
        Guid companyId,
        CancellationToken cancellationToken = default);

    Task<bool> IsApprovedDeveloperAsync(Guid companyId, CancellationToken cancellationToken = default);
}

public sealed record CatalogNotificationContext(
    Guid DeveloperTenantId,
    string DeveloperName,
    Guid ProjectId,
    string ProjectName,
    bool IsPublished,
    byte EffectiveVisibilityMode,
    DateTime? EarlyAccessEndsAtUtc,
    string? SafeUnitCode,
    decimal? Price,
    string CurrencyCode,
    IReadOnlyList<Guid> AllowedPartnerBrokerageIds);

/// <summary>
/// Read-only Dual-VIP & SummaryOnly-safe catalog lookup for Notifications fan-out.
/// Guarantees SummaryOnly never exposes unit codes or exact counts and Dual-VIP partner lists come straight from SQL Server.
/// </summary>
public interface ICatalogNotificationReader
{
    Task<CatalogNotificationContext?> GetProjectNotificationContextAsync(
        Guid projectId,
        Guid? unitId,
        CancellationToken cancellationToken = default);
}

public sealed record SponsoredBoostCampaignContext(
    Guid CampaignId,
    Guid DeveloperTenantId,
    string DeveloperName,
    Guid ProjectId,
    string ProjectName,
    string BadgeLabelEn,
    string BadgeLabelAr,
    Guid? TargetCommunityId,
    string? TargetCommunitySlug,
    string? TargetCommunityNameEn,
    string? TargetCommunityNameAr,
    bool IsActive,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc);

/// <summary>
/// Read-only Sponsored Campaign context owned by Marketplace for SponsoredLaunchBoost dispatch.
/// </summary>
public interface IMarketplaceBoostReader
{
    Task<SponsoredBoostCampaignContext?> GetCampaignBoostContextAsync(
        Guid campaignId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Guid>> GetDeveloperIdsInCommunityAsync(
        Guid communityId,
        CancellationToken cancellationToken = default);
}

/// <summary>
/// Allows Identity & Teams modules to revoke Push Notification device tokens immediately
/// upon logout, remote session revocation, or employee deactivation/deletion.
/// </summary>
public interface IPushDeviceRevoker
{
    Task RevokeAllForUserAsync(Guid userId, CancellationToken cancellationToken = default);
    Task RevokeForUserDeviceAsync(Guid userId, string deviceId, CancellationToken cancellationToken = default);
}

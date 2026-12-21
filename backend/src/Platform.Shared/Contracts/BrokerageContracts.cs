using Platform.Shared.Security;

namespace Platform.Shared.Contracts;

public sealed record BrokerageIdentitySnapshot(
    Guid CompanyId,
    string Name,
    string LegalName,
    string CountryCode,
    string? GoeicRegistryNo,
    string OfficialEmail,
    string PhoneNumber,
    string Address,
    bool IsPlatformVip,
    DateTime? VerifiedAtUtc);

/// <summary>Read-only verified brokerage identity facts owned by Identity.</summary>
public interface IBrokerageCompanyReader
{
    Task<BrokerageIdentitySnapshot?> GetBrokerageIdentityAsync(Guid companyId, CancellationToken ct = default);
}

public sealed record ScopedBrokerMember(
    Guid UserId,
    Guid MembershipId,
    string FullName,
    string Email,
    string JobTitle,
    Guid? TeamId,
    string? TeamName,
    DataScope DataScope,
    bool IsCompanyOwner,
    DateTime JoinedAtUtc);

/// <summary>Read-only DataScope-filtered team member lookup owned by Teams.</summary>
public interface IBrokerageTeamScopeReader
{
    Task<IReadOnlyList<ScopedBrokerMember>> GetScopedMembersAsync(
        Guid tenantId,
        Guid viewerUserId,
        DataScope scope,
        Guid? viewerTeamId,
        CancellationToken ct = default);
}

public sealed record BrokerSavedCounts(int SavedProjectsCount, int SavedUnitsCount);

public sealed record MarketplaceDiscoveryCounts(
    int TotalApprovedDevelopers,
    int VisibleProjectsCount,
    int ActiveOffersCount);

public sealed record BrokerageSavedItemsSnapshot(
    IReadOnlyList<MarketplaceProjectCard> Projects,
    IReadOnlyList<MarketplaceUnitCard> Units);

/// <summary>Read-only saved items &amp; marketplace counts owned by Marketplace.</summary>
public interface IMarketplaceBrokerageReader
{
    Task<Dictionary<Guid, BrokerSavedCounts>> GetSavedCountsByUsersAsync(
        Guid tenantId,
        IReadOnlyCollection<Guid> userIds,
        CancellationToken ct = default);

    Task<MarketplaceDiscoveryCounts> GetDiscoveryCountsAsync(CancellationToken ct = default);

    Task<BrokerageSavedItemsSnapshot> GetMySavedSnapshotAsync(CancellationToken ct = default);
}

public sealed record BrokerageFollowedDevItem(
    Guid DeveloperId,
    string DeveloperName,
    string CountryCode,
    DateTime FollowedAtUtc);

public sealed record BrokerageNotificationPreview(
    Guid Id,
    byte Type,
    byte Priority,
    string TitleEn,
    string TitleAr,
    string BodyEn,
    string BodyAr,
    string DeepLink,
    bool IsRead,
    DateTime CreatedAtUtc);

public sealed record BrokeragePersonalNotificationsSnapshot(
    IReadOnlyList<BrokerageFollowedDevItem> FollowedDevelopers,
    int TotalFollowedCount,
    int UnreadNotificationsCount,
    IReadOnlyList<BrokerageNotificationPreview> LatestNotifications);

/// <summary>Read-only follow &amp; notification counts owned by Notifications.</summary>
public interface INotificationsBrokerageReader
{
    Task<Dictionary<Guid, int>> GetFollowCountsByUsersAsync(
        Guid tenantId,
        IReadOnlyCollection<Guid> userIds,
        CancellationToken ct = default);

    Task<BrokeragePersonalNotificationsSnapshot> GetPersonalSnapshotAsync(
        int maxFollows,
        int maxNotifications,
        CancellationToken ct = default);
}

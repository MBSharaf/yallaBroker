using Platform.Shared.Contracts;
using Platform.Shared.Security;

namespace Platform.Modules.Brokerage.Application;

public sealed record BrokerageProfileDto(
    Guid CompanyId,
    string CompanyName,
    string LegalName,
    string CountryCode,
    string? GoeicRegistryNo,
    bool IsPlatformVip,
    DateTime? VerifiedAtUtc,
    string? About,
    string? Website,
    string? Phone,
    string? Email,
    string? City,
    string? Specialization);

public sealed record UpdateBrokerageProfileRequest(
    string? About,
    string? Website,
    string? Phone,
    string? Email,
    string? City,
    string? Specialization);

public sealed record BrokerActivityItemDto(
    long Id,
    Guid? UserId,
    string ActorName,
    string ActivityType,
    string EntityType,
    string EntityId,
    string Summary,
    DateTime OccurredAtUtc);

public sealed record BrokerageTeamMemberSummaryDto(
    Guid UserId,
    Guid MembershipId,
    string FullName,
    string Email,
    string JobTitle,
    Guid? TeamId,
    string? TeamName,
    DataScope DataScope,
    bool IsCompanyOwner,
    int FollowedDevelopersCount,
    int SavedProjectsCount,
    int SavedUnitsCount,
    int RecentActivityCount);

public sealed record BrokerageTeamSummaryDto(
    DataScope AppliedDataScope,
    int ScopedMembersCount,
    int TotalFollowedDevelopers,
    int TotalSavedProjects,
    int TotalSavedUnits,
    int RecentActivitiesLast7Days,
    IReadOnlyList<BrokerageTeamMemberSummaryDto> Members,
    IReadOnlyList<BrokerActivityItemDto> RecentActivity);

public sealed record BrokerageOverviewDto(
    Guid CompanyId,
    string CompanyName,
    bool IsPlatformVip,
    DateTime? VerifiedAtUtc,
    DataScope EffectiveDataScope,
    bool CanViewTeamActivity,
    int MyFollowedDevelopersCount,
    int TotalApprovedDevelopers,
    int TotalProjectsDiscovered,
    int ActiveOffersCount,
    int MySavedProjectsCount,
    int MySavedUnitsCount,
    int UnreadNotificationsCount,
    int MyLeadsCount,
    int MyDealsCount,
    int MyConversationsCount,
    IReadOnlyList<BrokerageFollowedDevItem> FollowedDevelopers,
    IReadOnlyList<BrokerageNotificationPreview> LatestNotifications,
    IReadOnlyList<BrokerActivityItemDto> MyRecentActivity,
    BrokerageTeamSummaryDto? TeamSummary);

public sealed record BrokerPersonalWorkspaceDto(
    Guid CompanyId,
    string CompanyName,
    bool IsPlatformVip,
    int UnreadNotificationsCount,
    IReadOnlyList<BrokerageFollowedDevItem> FollowedDevelopers,
    IReadOnlyList<MarketplaceProjectCard> SavedProjects,
    IReadOnlyList<MarketplaceUnitCard> SavedUnits,
    IReadOnlyList<BrokerageNotificationPreview> LatestNotifications,
    IReadOnlyList<BrokerActivityItemDto> MyActivity);

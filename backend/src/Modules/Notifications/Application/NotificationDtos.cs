using Platform.Modules.Notifications.Domain;

namespace Platform.Modules.Notifications.Application;

public sealed record NotificationDto(
    Guid Id,
    NotificationType Type,
    NotificationPriority Priority,
    string TitleEn,
    string TitleAr,
    string BodyEn,
    string BodyAr,
    string DeepLink,
    string? EntityType,
    Guid? EntityId,
    Guid? SourceDeveloperTenantId,
    bool IsRead,
    DateTime? ReadAtUtc,
    DateTime CreatedAtUtc);

public sealed record NotificationPageResponse(
    IReadOnlyList<NotificationDto> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int UnreadCount);

public sealed record UnreadCountResponse(int UnreadCount);

public sealed record NotificationPreferenceDto(
    NotificationType NotificationType,
    string Category,
    string LabelEn,
    string LabelAr,
    bool InAppEnabled,
    bool PushEnabled,
    bool EmailEnabled);

public sealed record UpdateNotificationPreferenceItem(
    NotificationType NotificationType,
    bool InAppEnabled,
    bool PushEnabled,
    bool EmailEnabled);

public sealed record UpdateNotificationPreferencesRequest(
    IReadOnlyList<UpdateNotificationPreferenceItem> Preferences);

public sealed record RegisterPushDeviceRequest(
    PushPlatform Platform,
    string Token,
    string? DeviceId = null,
    string? AppVersion = null,
    string? Language = null);

public sealed record UnregisterPushDeviceRequest(
    string? Token = null,
    string? DeviceId = null);

public sealed record FollowedDeveloperDto(
    Guid DeveloperId,
    string DeveloperName,
    string CountryCode,
    DateTime FollowedAtUtc);

public sealed record FollowStatusResponse(IReadOnlyList<Guid> FollowedDeveloperIds);

public sealed record DispatchSponsoredBoostRequest(
    Guid? TargetCommunityId = null,
    string? CustomHeadlineEn = null,
    string? CustomHeadlineAr = null);

public sealed record SponsoredBoostDispatchResult(
    Guid DispatchLogId,
    Guid CampaignId,
    Guid ProjectId,
    Guid? TargetCommunityId,
    int RecipientCount,
    int PushAttemptCount,
    int DailyUsedCount,
    int DailyLimit,
    DateTime DispatchedAtUtc);

public sealed record SponsoredPushDispatchLogItem(
    Guid Id,
    Guid CampaignId,
    Guid ProjectId,
    Guid? TargetCommunityId,
    int RecipientCount,
    DateTime DispatchedAtUtc);

public sealed record SponsoredPushQuotaDto(
    DateOnly DateUtc,
    int DailyLimit,
    int UsedToday,
    int RemainingToday,
    IReadOnlyList<SponsoredPushDispatchLogItem> RecentDispatches);

public sealed record UpdateAntiSpamLimitRequest(int DailyLimit);

public sealed record DeveloperReachDto(int FollowingCompanies, int FollowingBrokers, int ReachableBrokers);

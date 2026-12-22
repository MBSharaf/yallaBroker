using Platform.Modules.PlatformAdmin.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Primitives;

namespace Platform.Modules.PlatformAdmin.Application;

// -----------------------------------------------------------------------------
// Platform Analytics (Live DB Metrics — Zero Mock Data)
// -----------------------------------------------------------------------------

public sealed record DailyActivityPointDto(
    DateOnly DateUtc,
    int AuditEventsCount,
    int AdminActionsCount);

public sealed record PlatformAnalyticsOverviewDto(
    int TotalCompanies,
    int ActiveDevelopers,
    int ActiveBrokerages,
    int PendingCompanies,
    int UnderReviewCompanies,
    int SuspendedCompanies,
    int PlatformVipBrokerages,
    int TotalCompanyEmployees,
    int ActiveBrokers,
    int ActivePlatformAdmins,
    int PublishedProjects,
    int DraftProjects,
    int PublishedUnits,
    int AvailableUnits,
    int ReservedUnits,
    int SoldUnits,
    int PublishedPosts,
    int ActiveCommunities,
    int ActiveCampaigns,
    int ScheduledCampaigns,
    long TotalCampaignImpressions,
    long TotalCampaignClicks,
    decimal OverallCampaignCtrPercent,
    int ActiveConversations,
    int AiActiveConversations,
    int HumanActiveConversations,
    int WaitingForHumanConversations,
    int TotalLeads,
    int ActiveLeads,
    int TotalDeals,
    int ClosedSoldDeals,
    int FailedWebhooksDlqCount,
    int RetryingWebhooksCount,
    int PendingOutboxCount,
    int FailedOutboxCount,
    IReadOnlyList<DailyActivityPointDto> Last7DaysActivity,
    DateTime GeneratedAtUtc,
    int OpenSupportTickets);

// -----------------------------------------------------------------------------
// Content Moderation & Platform Announcements
// -----------------------------------------------------------------------------

public sealed record ModerateRemovePostRequest(string Reason);

public sealed record PostModerationRecordDto(
    Guid Id,
    Guid PostId,
    Guid DeveloperTenantId,
    string DeveloperName,
    string PostTitle,
    string Reason,
    Guid ModeratedByAdminId,
    DateTime ModeratedAtUtc);

public sealed record PlatformAnnouncementDto(
    Guid Id,
    string TitleEn,
    string TitleAr,
    string BodyEn,
    string BodyAr,
    AnnouncementAudience Audience,
    AnnouncementSeverity Severity,
    DateTime StartsAtUtc,
    DateTime? EndsAtUtc,
    bool IsActive,
    Guid CreatedByAdminId,
    int BroadcastRecipientCount,
    DateTime CreatedAtUtc,
    DateTime? UpdatedAtUtc);

public sealed record SavePlatformAnnouncementRequest(
    string TitleEn,
    string TitleAr,
    string BodyEn,
    string BodyAr,
    AnnouncementAudience Audience,
    AnnouncementSeverity Severity,
    DateTime StartsAtUtc,
    DateTime? EndsAtUtc,
    bool IsActive = true,
    bool NotifyAudience = false);

// -----------------------------------------------------------------------------
// Platform Staff & Custom Platform Admin Roles
// -----------------------------------------------------------------------------

public sealed record PlatformAdminRoleDto(
    Guid Id,
    string Name,
    string Description,
    bool IsSystemRole,
    bool IsSuperAdmin,
    int AssignedAdminsCount,
    IReadOnlyList<string> Permissions,
    DateTime CreatedAtUtc);

public sealed record SavePlatformAdminRoleRequest(
    string Name,
    string Description,
    IReadOnlyList<string> Permissions);

public sealed record CreatePlatformAdminRequest(
    string Email,
    string FullName,
    string PlatformRole,
    string Password);

public sealed record UpdatePlatformAdminRoleRequest(string PlatformRole);

public sealed record SetPlatformAdminStatusRequest(bool IsActive, string? Reason);

// -----------------------------------------------------------------------------
// System Health, Jobs, DLQ, Audit Logs & Settings
// -----------------------------------------------------------------------------

public sealed record RecurringJobStatusDto(
    string Id,
    string Cron,
    DateTime? LastExecutionUtc,
    DateTime? NextExecutionUtc,
    string LastState);

public sealed record PlatformSystemHealthDto(
    string OverallStatus,
    bool DatabaseHealthy,
    string DatabaseProvider,
    string StorageProvider,
    bool HangfireEnabled,
    int PendingOutboxMessages,
    int FailedOutboxMessages,
    int DeadLetterOutboxMessages,
    int ProcessedOutboxLast24h,
    int FailedWebhooksDlqCount,
    int RetryingWebhooksCount,
    int TotalWebhookDeliveries,
    IReadOnlyList<RecurringJobStatusDto> RecurringJobs,
    DateTime ServerUtcNow);

public sealed record AdminAuditLogItemDto(
    long Id,
    Guid? UserId,
    Guid? TenantId,
    ActorType ActorType,
    string Action,
    string EntityType,
    string EntityId,
    string? PreviousValuesJson,
    string? NewValuesJson,
    DateTime TimestampUtc,
    string? IpAddress,
    string CorrelationId,
    AuditOperationResult OperationResult);

public sealed record PlatformSettingDto(
    string Key,
    string Value,
    string Description,
    DateTime UpdatedAtUtc,
    Guid? UpdatedByUserId);

public sealed record UpdatePlatformSettingRequest(string Value, string? Description = null);

public static class PlatformAdminErrors
{
    public static readonly Error RoleNotFound = Error.NotFound("PLATFORM_ROLE_NOT_FOUND", "Platform admin role was not found.");
    public static readonly Error RoleNameTaken = Error.Conflict("PLATFORM_ROLE_NAME_TAKEN", "A platform admin role with this name already exists.");
    public static readonly Error SuperAdminProtected = Error.Forbidden("SUPER_ADMIN_PROTECTED", "The Super Admin system role cannot be modified or deleted.");
    public static readonly Error SystemRoleProtected = Error.Forbidden("SYSTEM_ROLE_PROTECTED", "System platform roles cannot be deleted.");
    public static readonly Error RoleInUse = Error.Conflict("PLATFORM_ROLE_IN_USE", "Cannot delete a platform admin role currently assigned to administrators.");
    public static readonly Error InvalidPlatformPermission = Error.Validation("INVALID_PLATFORM_PERMISSION", "Platform admin roles may only include Platform-scope governance permissions (BR-06 commercial neutrality).");
    public static readonly Error PrivilegeEscalationBlocked = Error.Forbidden("PRIVILEGE_ESCALATION_BLOCKED", "You cannot grant or assign permissions that you do not hold yourself.");
    public static readonly Error LastSuperAdminProtected = Error.Conflict("LAST_SUPER_ADMIN_PROTECTED", "Cannot deactivate or demote the last active Super Admin account.");
    public static readonly Error SelfDeactivationBlocked = Error.Conflict("SELF_DEACTIVATION_BLOCKED", "You cannot deactivate your own active administrator account.");
    public static readonly Error AnnouncementNotFound = Error.NotFound("ANNOUNCEMENT_NOT_FOUND", "Platform announcement was not found.");
    public static readonly Error SettingNotFound = Error.NotFound("PLATFORM_SETTING_NOT_FOUND", "Platform setting was not found.");
}

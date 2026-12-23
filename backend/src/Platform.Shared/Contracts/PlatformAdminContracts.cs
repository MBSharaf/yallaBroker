using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Primitives;

namespace Platform.Shared.Contracts;

/// <summary>
/// Resolves effective Platform-scope permission keys for custom or system Platform Admin roles.
/// Enforces BR-06: callers MUST still restrict resolved permissions strictly to CompanyType.Platform scope.
/// </summary>
public interface IPlatformAdminRolePermissionResolver
{
    Task<IReadOnlySet<string>?> ResolvePermissionsAsync(string roleName, CancellationToken cancellationToken = default);
}

public sealed record PlatformAdminStaffItem(
    Guid Id,
    string Email,
    string FullName,
    string PlatformRole,
    bool IsActive,
    bool MfaEnabled,
    DateTime? LastLoginAtUtc,
    DateTime CreatedAtUtc);

public sealed record IdentityPlatformMetrics(
    int TotalCompanies,
    int ActiveDevelopers,
    int ActiveBrokerages,
    int PendingCompanies,
    int UnderReviewCompanies,
    int SuspendedCompanies,
    int PlatformVipBrokerages,
    int TotalCompanyEmployees,
    int ActiveBrokers,
    int ActivePlatformAdmins);

/// <summary>
/// Cross-module bridge owned by Identity for Platform Admin staff governance &amp; aggregate analytics.
/// Keeps PlatformAdmin decoupled from IdentityDbContext.
/// </summary>
public interface IPlatformAdminStaffBridge
{
    Task<PagedResult<PlatformAdminStaffItem>> ListPlatformAdminsAsync(
        string? search,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);

    Task<PlatformAdminStaffItem?> GetPlatformAdminByIdAsync(Guid userId, CancellationToken cancellationToken = default);

    Task<Result<PlatformAdminStaffItem>> CreatePlatformAdminAsync(
        string email,
        string fullName,
        string platformRole,
        string plainPassword,
        CancellationToken cancellationToken = default);

    /// <summary>For an admin who lost their phone: they sign in with the password and set two-step sign-in up again.</summary>
    Task<Result<PlatformAdminStaffItem>> ResetPlatformAdminMfaAsync(Guid userId, CancellationToken cancellationToken = default);

    Task<Result<PlatformAdminStaffItem>> UpdatePlatformAdminRoleAsync(
        Guid userId,
        string platformRole,
        CancellationToken cancellationToken = default);

    Task<Result<PlatformAdminStaffItem>> SetPlatformAdminActiveStatusAsync(
        Guid userId,
        bool isActive,
        string reason,
        CancellationToken cancellationToken = default);

    Task<int> CountActiveSuperAdminsAsync(CancellationToken cancellationToken = default);

    Task<int> CountAdminsInRoleAsync(string roleName, CancellationToken cancellationToken = default);

    Task<IdentityPlatformMetrics> GetIdentityAnalyticsSnapshotAsync(CancellationToken cancellationToken = default);
}

public sealed record CatalogPlatformMetrics(
    int PublishedProjects,
    int DraftProjects,
    int PublishedUnits,
    int AvailableUnits,
    int ReservedUnits,
    int SoldUnits,
    int PublishedPosts);

public sealed record SponsorablePostOption(
    Guid PostId,
    string Title,
    DateTime PublishedAtUtc);

public sealed record SponsorableProjectOption(
    Guid ProjectId,
    Guid DeveloperTenantId,
    string DeveloperName,
    string ProjectName,
    string City,
    string District,
    byte VisibilityMode,
    IReadOnlyList<SponsorablePostOption> EligiblePosts);

public sealed record ModeratablePostItem(
    Guid PostId,
    Guid DeveloperTenantId,
    string DeveloperName,
    Guid? ProjectId,
    string? ProjectName,
    string Title,
    string Body,
    byte PostType,
    byte Status,
    byte VisibilityMode,
    DateTime PublishedAtUtc);

public sealed record ModeratedPostResult(
    Guid PostId,
    Guid DeveloperTenantId,
    string DeveloperName,
    string PostTitle);

/// <summary>
/// Cross-module bridge owned by Catalog for Platform Admin analytics, sponsorable project pickers,
/// and content moderation (strictly NO pricing/availability/commercial edits per BR-06).
/// </summary>
public interface ICatalogAdminBridge
{
    Task<CatalogPlatformMetrics> GetCatalogPlatformMetricsAsync(CancellationToken cancellationToken = default);

    Task<IReadOnlyList<SponsorableProjectOption>> ListSponsorableProjectsAsync(
        string? search,
        int take,
        CancellationToken cancellationToken = default);

    Task<PagedResult<ModeratablePostItem>> ListModeratablePostsAsync(
        string? search,
        Guid? developerId,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);

    Task<PagedResult<ModeratableProjectItem>> ListModeratableProjectsAsync(string? search, int page, int pageSize, CancellationToken cancellationToken = default);

    /// <summary>Takes a project off the market until the platform team shows it again. It changes nothing in its prices or units.</summary>
    Task<Result<ModeratableProjectItem>> HideProjectAsync(Guid projectId, string reason, CancellationToken cancellationToken = default);

    Task<Result<ModeratableProjectItem>> ShowProjectAsync(Guid projectId, CancellationToken cancellationToken = default);

    Task<Result<ModeratedPostResult>> ArchiveViolatingPostAsync(
        Guid postId,
        CancellationToken cancellationToken = default);
}

public sealed record ChatPlatformMetrics(
    int ActiveConversations,
    int AiActiveConversations,
    int HumanActiveConversations,
    int WaitingForHumanConversations,
    int FailedWebhooksDlqCount,
    int RetryingWebhooksCount,
    int TotalWebhookDeliveries);

public sealed record AdminWebhookDeliveryItem(
    Guid Id,
    Guid DeveloperTenantId,
    string DeveloperName,
    Guid EventId,
    string EventType,
    Guid? ConversationId,
    string CorrelationId,
    string TargetUrl,
    byte Status,
    int AttemptCount,
    int MaxAttempts,
    int? LastHttpStatusCode,
    int? LastLatencyMs,
    string? LastError,
    DateTime? NextRetryAtUtc,
    DateTime? LastAttemptAtUtc,
    int ReplayedCount,
    DateTime CreatedAtUtc);

/// <summary>
/// Cross-module bridge owned by Chat for live conversation metrics and Failed Webhook DLQ inspection &amp; replay.
/// Never exposes raw HMAC secrets or private message bodies.
/// </summary>
public interface IChatAdminBridge
{
    Task<ChatPlatformMetrics> GetChatPlatformMetricsAsync(CancellationToken cancellationToken = default);

    Task<PagedResult<AdminWebhookDeliveryItem>> ListFailedWebhookDeliveriesAsync(
        byte? statusFilter,
        Guid? developerTenantId,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);

    Task<Result<AdminWebhookDeliveryItem>> ReplayWebhookDeliveryAsync(
        Guid deliveryId,
        CancellationToken cancellationToken = default);
}

/// <summary>Aggregate CRM counts only (ZERO lead ownership, deal commercial edits, or private notes per BR-06).</summary>
public sealed record CrmPlatformMetrics(
    int TotalLeads,
    int ActiveLeads,
    int TotalDeals,
    int ClosedSoldDeals);

public interface ICrmPlatformMetricsReader
{
    Task<CrmPlatformMetrics> GetCrmPlatformMetricsAsync(CancellationToken cancellationToken = default);
}

public sealed record MarketplacePlatformMetrics(
    int ActiveCommunities,
    int ActiveCampaigns,
    int ScheduledCampaigns,
    long TotalCampaignImpressions,
    long TotalCampaignClicks);

public interface IMarketplaceAdminMetricsReader
{
    Task<MarketplacePlatformMetrics> GetMarketplacePlatformMetricsAsync(CancellationToken cancellationToken = default);
}

/// <summary>
/// Reuses the existing Phase 10 unified notification engine to broadcast official Platform Announcements
/// to approved companies without creating any duplicate notification pipeline.
/// </summary>
public interface IAnnouncementBroadcastBridge
{
    Task<int> BroadcastPlatformAnnouncementAsync(
        Guid announcementId,
        string titleEn,
        string titleAr,
        string bodyEn,
        string bodyAr,
        byte audience,
        CancellationToken cancellationToken = default);
}

/// <summary>The platform team answered a support ticket. Notifications tells the employee who opened it.</summary>
public sealed record SupportReplyDomainEvent(
    Guid EventId,
    DateTime OccurredAtUtc,
    Guid TicketId,
    Guid TenantId,
    Guid RecipientUserId,
    string Subject) : IDomainEvent
{
    public const string Type = "platform.support.replied";

    public string EventType => Type;
}

/// <summary>Something waits for the platform team. Notifications tells the admins whose role has the permission.</summary>
public sealed record PlatformTeamAlertDomainEvent(
    Guid EventId,
    DateTime OccurredAtUtc,
    string Permission,
    string TitleEn,
    string TitleAr,
    string Body,
    string DeepLink,
    string EntityType,
    Guid EntityId) : IDomainEvent
{
    public const string Type = "platform.team.alert";

    public string EventType => Type;
}

/// <param name="HiddenReason">Null while the project is on the market.</param>
public sealed record ModeratableProjectItem(
    Guid ProjectId, Guid DeveloperTenantId, string DeveloperName, string Name, string City, string? HiddenReason, DateTime? HiddenAtUtc);

/// <summary>The platform team changed something of a company. Notifications tells its owners.</summary>
public sealed record CompanyOwnerNoticeDomainEvent(
    Guid EventId, DateTime OccurredAtUtc, Guid CompanyId, string TitleEn, string TitleAr, string BodyEn, string BodyAr, string DeepLink, Guid? UserId = null) : IDomainEvent
{
    public const string Type = "platform.company.owner_notice";

    public string EventType => Type;
}

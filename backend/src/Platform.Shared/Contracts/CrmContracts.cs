using Platform.Shared.Primitives;

namespace Platform.Shared.Contracts;

public sealed record BrokerCrmCounts(int MyLeadsCount, int MyDealsCount);

public sealed record DeveloperCrmKpiSummary(
    int TotalLeads,
    int PendingLeads,
    int ActiveLeads,
    int TotalDeals,
    int CompletedDeals);

/// <summary>
/// Read-only cross-module CRM KPIs owned by Platform.Modules.Crm so Brokerage &amp; Developer Overviews
/// display 100% live lead and deal metrics without referencing CrmDbContext directly.
/// </summary>
public interface ICrmMetricsReader
{
    Task<BrokerCrmCounts> GetBrokerCrmCountsAsync(
        Guid brokerageTenantId,
        Guid brokerUserId,
        CancellationToken ct = default);

    Task<DeveloperCrmKpiSummary> GetDeveloperCrmKpisAsync(
        Guid developerTenantId,
        CancellationToken ct = default);
}

public sealed record CrmCatalogProjectSnapshot(
    Guid ProjectId,
    Guid DeveloperTenantId,
    string ProjectName);

public sealed record CrmCatalogUnitSnapshot(
    Guid UnitId,
    Guid ProjectId,
    Guid DeveloperTenantId,
    string ProjectName,
    string UnitCode,
    decimal Price,
    string CurrencyCode,
    byte Status,
    byte[] RowVersion,
    byte UnitType = 0,
    decimal? CommissionPercent = null);

/// <summary>
/// Cross-module contract owned by Catalog allowing CRM Deals to validate developer project/unit ownership
/// and atomically synchronize unit availability (Reserved / Sold) with strict double-booking protection.
/// </summary>
public interface ICatalogUnitLifecycleWriter
{
    Task<Result<CrmCatalogProjectSnapshot>> GetDeveloperProjectAsync(
        Guid developerTenantId,
        Guid projectId,
        CancellationToken ct = default);

    Task<Result<CrmCatalogUnitSnapshot>> GetDeveloperUnitAsync(
        Guid developerTenantId,
        Guid unitId,
        CancellationToken ct = default);

    /// <summary>
    /// Atomically locks a unit to Reserved (2) or Sold (3), or frees a reserved unit (1) when a hold ends. Fails with 409 UNIT_ALREADY_LOCKED
    /// if another deal reserved/sold the unit concurrently, or UNIT_ROWVERSION_CONFLICT if stale.
    /// </summary>
    Task<Result> SyncUnitStatusForDealAsync(
        Guid developerTenantId,
        Guid unitId,
        byte targetUnitStatus,
        bool allowFromReserved,
        byte[]? expectedRowVersion,
        string dealReference,
        CancellationToken ct = default);
}

/// <summary>
/// Read-only audience and assignee resolver owned by Teams for CRM notifications and employee assignment validation.
/// </summary>
public interface ICrmAudienceReader
{
    Task<IReadOnlyList<AudienceRecipient>> GetDeveloperLeadStaffAsync(
        Guid developerTenantId,
        CancellationToken ct = default);

    Task<(bool Exists, string? FullName)> GetActiveCompanyEmployeeAsync(
        Guid tenantId,
        Guid userId,
        CancellationToken ct = default);
}

/// <summary>A broker with a client or an open deal. The unit is empty when the client is on the project only.</summary>
public sealed record InterestedBroker(Guid UserId, Guid BrokerageTenantId, Guid? UnitId, string? UnitCode);

/// <summary>Who follows a client on a project, owned by CRM, so that Notifications can tell them what changed.</summary>
public interface ICrmInterestReader
{
    /// <summary>Leaves out clients who were refused or archived, and deals that were lost or refused.</summary>
    Task<IReadOnlyList<InterestedBroker>> GetInterestedBrokersAsync(Guid developerTenantId, Guid projectId, CancellationToken ct = default);
}

public static class CrmOutboxEventTypes
{
    public const string CrmNotificationDispatch = "crm.notification.dispatch";
}

/// <summary>Matches Platform.Modules.Notifications.Domain.NotificationType values for CRM events.</summary>
public enum CrmNotificationKind : byte
{
    LeadAccepted = 12,
    LeadRejected = 13,
    LeadUpdated = 14,
    DealStatusChanged = 15,
    NewActivity = 16
}

public sealed record CrmNotificationOutboxPayload(
    Guid EventId,
    DateTime OccurredAtUtc,
    CrmNotificationKind Kind,
    Guid DeveloperTenantId,
    Guid BrokerageTenantId,
    Guid? TargetUserId,
    Guid? TargetTenantId,
    bool NotifyDeveloperLeadTeam,
    bool IsHighPriority,
    string TitleEn,
    string TitleAr,
    string BodyEn,
    string BodyAr,
    string DeepLink,
    string EntityType,
    Guid EntityId);

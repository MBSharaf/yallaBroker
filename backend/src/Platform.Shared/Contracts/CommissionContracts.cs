using Platform.Shared.Primitives;

namespace Platform.Shared.Contracts;

/// <summary>
/// Read-only snapshot of a CRM Deal used by Platform.Modules.Commissions to evaluate rules
/// and bind a CommissionRecord to the authoritative Deal/Unit without coupling DbContexts.
/// </summary>
public sealed record CommissionDealSnapshot(
    Guid DealId,
    string DealReference,
    Guid DeveloperTenantId,
    string DeveloperName,
    Guid BrokerageTenantId,
    string BrokerageName,
    Guid BrokerUserId,
    string BrokerDisplayName,
    Guid ProjectId,
    string ProjectName,
    Guid? UnitId,
    string? UnitCode,
    byte? UnitType,
    decimal DealValue,
    string CurrencyCode,
    byte DealStatus,
    decimal? UnitCommissionPercent = null);

public interface ICrmDealCommissionReader
{
    Task<Result<CommissionDealSnapshot>> GetDeveloperDealSnapshotAsync(
        Guid developerTenantId,
        Guid dealId,
        CancellationToken ct = default);
}

public static class CommissionOutboxEventTypes
{
    public const string CommissionNotificationDispatch = "commissions.notification.dispatch";
}

public sealed record CommissionNotificationOutboxPayload(
    Guid EventId,
    DateTime OccurredAtUtc,
    Guid DeveloperTenantId,
    Guid BrokerageTenantId,
    Guid TargetUserId,
    bool IsHighPriority,
    string TitleEn,
    string TitleAr,
    string BodyEn,
    string BodyAr,
    string DeepLink,
    Guid CommissionRecordId);

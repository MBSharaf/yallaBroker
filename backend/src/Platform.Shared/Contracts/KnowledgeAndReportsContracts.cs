using Platform.Shared.Primitives;

namespace Platform.Shared.Contracts;

/// <summary>
/// Verified external AI Automation identity derived strictly from X-Platform-Agent-Key + HMAC-SHA256.
/// </summary>
public sealed record VerifiedAiAgentContext(
    Guid DeveloperTenantId,
    string AgentKeyId,
    Guid? ConversationId,
    Guid? VerifiedBrokerageTenantId,
    bool IsBrokeragePlatformVip,
    Guid? BrokerUserId);

/// <summary>
/// Cross-module Zero-Trust AI authenticator implemented by Chat so Knowledge &amp; other AI gateways
/// reuse the exact same HMAC-SHA256 credentials, tenant verification, and security auditing.
/// </summary>
public interface IAiAgentAuthenticator
{
    Task<Result<VerifiedAiAgentContext>> AuthenticateSignedRequestAsync(
        string? agentKeyId,
        string? timestampHeader,
        string? signatureHeader,
        string canonicalPayload,
        Guid? conversationId,
        CancellationToken ct = default);
}

/// <summary>
/// Read-only lookup of Developer private VIP partner relationships owned by Catalog.
/// </summary>
public interface IVipPartnerMembershipReader
{
    Task<bool> IsPrivateVipPartnerAsync(
        Guid developerTenantId,
        Guid brokerageTenantId,
        CancellationToken ct = default);

    Task<IReadOnlySet<Guid>> GetDevelopersGrantingPrivateVipAsync(
        Guid brokerageTenantId,
        CancellationToken ct = default);
}

/// <summary>
/// Lightweight analytics hook allowing Catalog's WhatsApp Broadcaster &amp; public project teaser
/// to record real link generation and open events in Knowledge/Analytics without coupling DbContexts.
/// </summary>
public interface IWhatsAppAnalyticsRecorder
{
    Task RecordBroadcastGeneratedAsync(
        Guid developerTenantId,
        Guid projectId,
        string projectName,
        string languageCode,
        CancellationToken ct = default);

    Task RecordTeaserLinkOpenedAsync(
        Guid developerTenantId,
        Guid projectId,
        string projectName,
        CancellationToken ct = default);
}

// ===== Enterprise Reports Cross-Module Read-Only Contracts (FR-28 — 100% Live DB Queries) =====

public sealed record ProjectInventoryReportRow(
    Guid ProjectId,
    string ProjectName,
    string City,
    byte ProjectStatus,
    byte VisibilityMode,
    int TotalUnits,
    int AvailableUnits,
    int ReservedUnits,
    int SoldUnits,
    int UnavailableUnits,
    decimal? MinAvailablePrice,
    decimal TotalSoldInventoryValue,
    string CurrencyCode,
    int ActiveOffersCount);

public sealed record DeveloperInventoryReportData(
    int TotalProjects,
    int PublishedProjects,
    int TotalUnits,
    int AvailableUnits,
    int ReservedUnits,
    int SoldUnits,
    int UnavailableUnits,
    int PublishedPostsInPeriod,
    int PriceChangesInPeriod,
    int ActiveOffersCount,
    int PrivateVipPartnersCount,
    IReadOnlyList<ProjectInventoryReportRow> Projects);

public interface ICatalogReportReader
{
    Task<DeveloperInventoryReportData> GetDeveloperInventoryReportAsync(
        Guid developerTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        CancellationToken ct = default);
}

public sealed record StatusCountBucket(byte Status, string Label, int Count);

public sealed record EmployeePerformanceReportRow(
    Guid UserId,
    string DisplayName,
    int AssignedLeads,
    int AcceptedLeads,
    int ActiveDeals,
    int SoldDeals,
    decimal ClosedDealValue,
    decimal ConversionRatePercent);

public sealed record PartnerPerformanceReportRow(
    Guid CompanyId,
    string CompanyName,
    int LeadsCount,
    int DealsCount,
    int SoldDealsCount,
    decimal ClosedDealValue);

public sealed record ProjectCrmBreakdownRow(
    Guid ProjectId,
    string ProjectName,
    int LeadsCount,
    int DealsCount,
    int SoldDealsCount,
    decimal ClosedDealValue);

public sealed record DeveloperCrmReportData(
    int TotalLeadsInPeriod,
    int PendingLeads,
    int AcceptedLeads,
    int RejectedLeads,
    int ConvertedLeads,
    int TotalDealsInPeriod,
    int ActiveDeals,
    int ReservedDeals,
    int SoldDeals,
    int LostOrRejectedDeals,
    decimal TotalPipelineValue,
    decimal ClosedSoldValue,
    string CurrencyCode,
    decimal LeadToDealConversionPercent,
    decimal DealWinRatePercent,
    IReadOnlyList<StatusCountBucket> LeadsByStatus,
    IReadOnlyList<StatusCountBucket> DealsByStatus,
    IReadOnlyList<EmployeePerformanceReportRow> EmployeePerformance,
    IReadOnlyList<PartnerPerformanceReportRow> TopBrokerages,
    IReadOnlyList<ProjectCrmBreakdownRow> ProjectBreakdown);

public sealed record BrokerageCrmReportData(
    int TotalLeadsInPeriod,
    int PendingLeads,
    int AcceptedLeads,
    int RejectedLeads,
    int ConvertedLeads,
    int TotalDealsInPeriod,
    int ActiveDeals,
    int ReservedDeals,
    int SoldDeals,
    int LostOrRejectedDeals,
    decimal TotalPipelineValue,
    decimal ClosedSoldValue,
    string CurrencyCode,
    decimal LeadToDealConversionPercent,
    decimal DealWinRatePercent,
    IReadOnlyList<StatusCountBucket> LeadsByStatus,
    IReadOnlyList<StatusCountBucket> DealsByStatus,
    IReadOnlyList<EmployeePerformanceReportRow> BrokerPerformance,
    IReadOnlyList<PartnerPerformanceReportRow> TopDevelopers,
    IReadOnlyList<ProjectCrmBreakdownRow> TopProjects);

public interface ICrmReportReader
{
    Task<DeveloperCrmReportData> GetDeveloperCrmReportAsync(
        Guid developerTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        IReadOnlyCollection<Guid>? scopedEmployeeUserIds,
        CancellationToken ct = default);

    Task<BrokerageCrmReportData> GetBrokerageCrmReportAsync(
        Guid brokerageTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        IReadOnlyCollection<Guid>? scopedBrokerUserIds,
        CancellationToken ct = default);
}

public sealed record CommissionReportSummary(
    int TotalRecords,
    int PendingCount,
    int EligibleCount,
    int ApprovedCount,
    int PartiallyPaidCount,
    int PaidCount,
    int CancelledCount,
    decimal TotalAccruedAmount,
    decimal TotalPaidAmount,
    decimal TotalRemainingAmount,
    string CurrencyCode);

public interface ICommissionReportReader
{
    Task<CommissionReportSummary> GetDeveloperCommissionReportAsync(
        Guid developerTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        CancellationToken ct = default);

    Task<CommissionReportSummary> GetBrokerageDisclosedCommissionReportAsync(
        Guid brokerageTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        IReadOnlyCollection<Guid>? scopedBrokerUserIds,
        CancellationToken ct = default);
}

public sealed record DeveloperChatReportData(
    int ConversationsInPeriod,
    int AiActiveCount,
    int WaitingForHumanCount,
    int HumanActiveCount,
    int ClosedOrArchivedCount,
    int TotalTakeoverEventsInPeriod,
    int AiMessagesInPeriod,
    int HumanDeveloperMessagesInPeriod,
    int BrokerMessagesInPeriod,
    decimal HumanTakeoverRatePercent);

public sealed record BrokerageChatReportData(
    int ConversationsInPeriod,
    int HumanAssistedCount,
    int BrokerMessagesInPeriod,
    int AiRepliesReceivedInPeriod,
    int HumanRepliesReceivedInPeriod);

public interface IChatReportReader
{
    Task<DeveloperChatReportData> GetDeveloperChatReportAsync(
        Guid developerTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        CancellationToken ct = default);

    Task<BrokerageChatReportData> GetBrokerageChatReportAsync(
        Guid brokerageTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        IReadOnlyCollection<Guid>? scopedBrokerUserIds,
        CancellationToken ct = default);
}

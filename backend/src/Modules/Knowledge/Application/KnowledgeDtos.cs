using Platform.Modules.Knowledge.Domain;
using Platform.Shared.Contracts;
using Platform.Shared.Security;

namespace Platform.Modules.Knowledge.Application;

// ===== Knowledge Center DTOs =====

public sealed record KnowledgeDocumentFilter(
    KnowledgeCategory? Category = null,
    KnowledgeVisibilityMode? VisibilityMode = null,
    KnowledgeDocumentStatus? Status = null,
    Guid? DeveloperId = null,
    Guid? ProjectId = null,
    bool? AiSourceOnly = null,
    string? Search = null,
    int Page = 1,
    int PageSize = 25);

public sealed record KnowledgeDocumentSummaryDto(
    Guid Id,
    Guid DeveloperTenantId,
    string DeveloperName,
    string Title,
    string? Description,
    KnowledgeCategory Category,
    Guid? ProjectId,
    string? ProjectName,
    Guid? UnitId,
    string? UnitCode,
    KnowledgeVisibilityMode VisibilityMode,
    KnowledgeDocumentStatus Status,
    bool IsAiSourceEnabled,
    string LanguageCode,
    string? TagsCsv,
    string? FaqQuestion,
    string? FaqAnswerPreview,
    int CurrentVersionNumber,
    string? CurrentFileName,
    string? CurrentContentType,
    long? CurrentFileSizeBytes,
    bool HasVerifiedFile,
    DateTime? PublishedAtUtc,
    DateTime CreatedAtUtc,
    DateTime? UpdatedAtUtc);

public sealed record KnowledgeDocumentVersionDto(
    Guid Id,
    int VersionNumber,
    string ChangeNote,
    string? FileName,
    string? ContentType,
    long? FileSizeBytes,
    bool IsFileVerified,
    string? TextContentSnapshot,
    string UploadedByDisplayName,
    DateTime PublishedAtUtc);

public sealed record KnowledgeDocumentDetailDto(
    KnowledgeDocumentSummaryDto Summary,
    string? FaqAnswer,
    string? CurrentDownloadUrl,
    DateTime? CurrentDownloadExpiresAtUtc,
    IReadOnlyList<KnowledgeDocumentVersionDto> Versions,
    byte[] RowVersion);

public sealed record KnowledgeDownloadUrlDto(
    Guid DocumentId,
    int VersionNumber,
    string FileName,
    string ContentType,
    long? FileSizeBytes,
    string DownloadUrl,
    DateTime ExpiresAtUtc);

public sealed record CreateKnowledgeDocumentRequest(
    string Title,
    string? Description,
    KnowledgeCategory Category,
    Guid? ProjectId,
    Guid? UnitId,
    KnowledgeVisibilityMode VisibilityMode,
    KnowledgeDocumentStatus InitialStatus,
    bool IsAiSourceEnabled,
    string? LanguageCode,
    string? TagsCsv,
    string? FaqQuestion,
    string? FaqAnswer);

public sealed record UpdateKnowledgeDocumentRequest(
    string Title,
    string? Description,
    KnowledgeCategory Category,
    Guid? ProjectId,
    Guid? UnitId,
    KnowledgeVisibilityMode VisibilityMode,
    string? LanguageCode,
    string? TagsCsv,
    string? FaqQuestion,
    string? FaqAnswer,
    byte[]? RowVersion = null);

public sealed record ToggleAiSourceRequest(bool IsAiSourceEnabled);

public sealed record SetKnowledgeStatusRequest(KnowledgeDocumentStatus Status);

public sealed record PrepareKnowledgeVersionUploadRequest(
    string FileName,
    string ContentType,
    long SizeBytes,
    string? ChangeNote);

public sealed record PrepareKnowledgeVersionUploadResponse(
    Guid VersionId,
    int VersionNumber,
    string StorageKey,
    string UploadUrl,
    string Method,
    DateTime ExpiresAtUtc,
    IReadOnlyDictionary<string, string> RequiredHeaders);

public sealed record CreateKnowledgeTextRevisionRequest(
    string ChangeNote,
    string? FaqQuestion,
    string FaqAnswer);

// ===== Authorized AI Knowledge Gateway DTOs =====

public sealed record AiKnowledgeQuery(
    Guid? ConversationId = null,
    Guid? ProjectId = null,
    KnowledgeCategory? Category = null,
    string? Search = null,
    int PageSize = 20);

public sealed record AiKnowledgeItemDto(
    Guid DocumentId,
    string Title,
    string? Description,
    KnowledgeCategory Category,
    Guid? ProjectId,
    string? ProjectName,
    Guid? UnitId,
    string? UnitCode,
    KnowledgeVisibilityMode VisibilityMode,
    string LanguageCode,
    string? TagsCsv,
    string? FaqQuestion,
    string? FaqAnswer,
    int VersionNumber,
    string? FileName,
    string? ContentType,
    string? DownloadUrl,
    DateTime? DownloadExpiresAtUtc,
    DateTime? UpdatedAtUtc);

public sealed record AiKnowledgeSearchResponse(
    Guid DeveloperTenantId,
    Guid? ConversationId,
    Guid? VerifiedBrokerageTenantId,
    bool IsBrokeragePlatformVip,
    bool IsBrokeragePrivateVip,
    int TotalMatched,
    IReadOnlyList<AiKnowledgeItemDto> Items);

// ===== Enterprise Reports DTOs (FR-28 — 100% Live DB Queries) =====

public sealed record ReportDateRangeFilter(
    DateTime? FromUtc = null,
    DateTime? ToUtc = null);

public sealed record WhatsAppEffectivenessProjectRow(
    Guid ProjectId,
    string ProjectName,
    int BroadcastsGenerated,
    int TeaserClicks,
    int LeadsGenerated,
    decimal ClickToLeadRatePercent);

public sealed record WhatsAppEffectivenessReportDto(
    int TotalBroadcastsGenerated,
    int TotalTeaserClicks,
    int TotalLeadsInPeriod,
    decimal OverallClickToLeadRatePercent,
    IReadOnlyList<WhatsAppEffectivenessProjectRow> ByProject);

public sealed record KnowledgeSummaryMetricsDto(
    int TotalDocuments,
    int ActiveDocuments,
    int AiEnabledDocuments,
    int PublicDocuments,
    int VipRestrictedDocuments,
    int InternalOnlyDocuments);

public sealed record DeveloperEnterpriseReportDto(
    Guid DeveloperTenantId,
    string CompanyName,
    DateTime FromUtc,
    DateTime ToUtc,
    DataScope AppliedDataScope,
    DateTime GeneratedAtUtc,
    DeveloperInventoryReportData Inventory,
    DeveloperCrmReportData Crm,
    CommissionReportSummary Commissions,
    DeveloperChatReportData Chat,
    WhatsAppEffectivenessReportDto WhatsAppEffectiveness,
    KnowledgeSummaryMetricsDto Knowledge);

public sealed record BrokerageEnterpriseReportDto(
    Guid BrokerageTenantId,
    string CompanyName,
    DateTime FromUtc,
    DateTime ToUtc,
    DataScope AppliedDataScope,
    bool IsPlatformVip,
    DateTime GeneratedAtUtc,
    BrokerageCrmReportData Crm,
    CommissionReportSummary DisclosedCommissions,
    BrokerageChatReportData Chat,
    int AccessibleKnowledgeDocsCount);

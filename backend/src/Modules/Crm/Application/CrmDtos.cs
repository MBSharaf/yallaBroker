using Platform.Modules.Crm.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Primitives;

namespace Platform.Modules.Crm.Application;

public sealed record RegisterLeadRequest(
    Guid DeveloperTenantId,
    Guid ProjectId,
    Guid? UnitId,
    string CustomerFullName,
    string CustomerPhone,
    string? CustomerEmail = null,
    decimal? CustomerBudget = null,
    string? CurrencyCode = "EGP",
    string? LeadSource = "Broker Network",
    string? InitialNote = null,
    Guid? BrokerageTenantId = null);

public sealed record UpdateLeadByBrokerRequest(
    string CustomerFullName,
    string CustomerPhone,
    string? CustomerEmail = null,
    decimal? CustomerBudget = null,
    string? LeadSource = null,
    byte[]? RowVersion = null);

public sealed record UpdateLeadByDeveloperRequest(
    string CustomerFullName,
    string CustomerPhone,
    string? CustomerEmail = null,
    decimal? CustomerBudget = null,
    string? LeadSource = null,
    Guid? UnitId = null,
    byte[]? RowVersion = null);

public enum LeadReviewDecision : byte
{
    UnderReview = 1,
    Accept = 2,
    Reject = 3,
    RequestUpdate = 4
}

public sealed record ReviewLeadRequest(
    LeadReviewDecision Decision,
    string? ReasonOrMessage = null);

public sealed record AssignEmployeeRequest(Guid EmployeeUserId);

public sealed record AddCrmNoteRequest(
    string Content,
    bool IsInternal = false);

public sealed record LeadFilter(
    Guid? DeveloperId = null,
    Guid? BrokerageId = null,
    Guid? ProjectId = null,
    Guid? UnitId = null,
    LeadStatus? Status = null,
    Guid? AssignedEmployeeId = null,
    DateTime? SubmittedFromUtc = null,
    DateTime? SubmittedToUtc = null,
    string? Search = null,
    int Page = 1,
    int PageSize = 25);

/// <summary>Certified immutable registration receipt returned immediately upon CIL submission.</summary>
public sealed record CilReceiptDto(
    Guid LeadId,
    string ReferenceCode,
    DateTime SubmittedAtUtc,
    string DeveloperName,
    string ProjectName,
    string? UnitCode,
    string BrokerageName,
    string BrokerDisplayName,
    string CustomerFullName,
    LeadStatus Status,
    DateTime? ProtectedUntilUtc = null,
    DateTime? ResponseDueAtUtc = null);

public sealed record LeadSummaryDto(
    Guid Id,
    string ReferenceCode,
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
    string CustomerFullName,
    string CustomerPhone,
    string? CustomerEmail,
    decimal? CustomerBudget,
    string CurrencyCode,
    string LeadSource,
    DateTime SubmittedAtUtc,
    LeadStatus Status,
    bool CanBrokerEditCoreFields,
    string? RejectionReason,
    string? UpdateRequestMessage,
    Guid? AssignedEmployeeUserId,
    string? AssignedEmployeeDisplayName,
    Guid? ConvertedDealId,
    string? LastNotePreview,
    DateTime LastActivityAtUtc,
    byte[] RowVersion,
    DateTime? ProtectedUntilUtc = null,
    DateTime? ResponseDueAtUtc = null);

public sealed record CrmNoteDto(
    Guid Id,
    Guid AuthorUserId,
    string AuthorDisplayName,
    CompanyType AuthorCompanyType,
    string Content,
    bool IsInternal,
    DateTime CreatedAtUtc);

public sealed record LeadHistoryItemDto(
    Guid Id,
    Guid ActorUserId,
    string ActorDisplayName,
    CompanyType ActorCompanyType,
    string EventType,
    LeadStatus? FromStatus,
    LeadStatus? ToStatus,
    string Summary,
    DateTime OccurredAtUtc);

public sealed record LeadDetailDto(
    LeadSummaryDto Summary,
    IReadOnlyList<CrmNoteDto> Notes,
    IReadOnlyList<LeadHistoryItemDto> History);

public sealed record ConvertLeadToDealRequest(
    Guid? UnitId = null,
    decimal DealValue = 0m,
    string? CurrencyCode = "EGP",
    DealStatus InitialStatus = DealStatus.Accepted,
    Guid? ResponsibleEmployeeUserId = null,
    string? DisclosedCommissionNote = null,
    byte[]? UnitRowVersion = null);

public sealed record CreateDealRequest(
    Guid ProjectId,
    Guid? UnitId,
    Guid BrokerageTenantId,
    Guid? BrokerUserId,
    string CustomerFullName,
    string CustomerPhone,
    decimal DealValue,
    string? CurrencyCode = "EGP",
    DealStatus InitialStatus = DealStatus.UnderReview,
    Guid? ResponsibleEmployeeUserId = null,
    string? DisclosedCommissionNote = null,
    byte[]? UnitRowVersion = null);

/// <param name="UnitId">Empty takes the unit of the client.</param>
/// <param name="DealValue">Zero takes the price of the unit.</param>
/// <param name="Note">What the broker asks for, for example a day to see the unit.</param>
public sealed record OfferDealRequest(Guid LeadId, Guid? UnitId = null, decimal DealValue = 0m, string? Note = null);

public sealed record UpdateDealRequest(
    Guid? UnitId,
    decimal DealValue,
    string? CurrencyCode = "EGP",
    string? DisclosedCommissionNote = null,
    Guid? ResponsibleEmployeeUserId = null,
    byte[]? RowVersion = null);

public sealed record TransitionDealStatusRequest(
    DealStatus TargetStatus,
    string? Reason = null,
    byte[]? RowVersion = null,
    byte[]? UnitRowVersion = null);

public sealed record DealFilter(
    Guid? DeveloperId = null,
    Guid? BrokerageId = null,
    Guid? ProjectId = null,
    Guid? UnitId = null,
    DealStatus? Status = null,
    Guid? ResponsibleEmployeeId = null,
    decimal? MinValue = null,
    decimal? MaxValue = null,
    DateTime? CreatedFromUtc = null,
    DateTime? CreatedToUtc = null,
    string? Search = null,
    int Page = 1,
    int PageSize = 25);

public sealed record DealSummaryDto(
    Guid Id,
    string DealReference,
    Guid? LeadId,
    string? LeadReferenceCode,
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
    string CustomerFullName,
    string CustomerPhone,
    decimal DealValue,
    string CurrencyCode,
    string? DisclosedCommissionNote,
    DealStatus Status,
    string? StatusReason,
    Guid? ResponsibleEmployeeUserId,
    string? ResponsibleEmployeeDisplayName,
    DateTime? ReservedAtUtc,
    DateTime? ContractedAtUtc,
    DateTime? ClosedAtUtc,
    string? LastNotePreview,
    DateTime LastActivityAtUtc,
    DateTime CreatedAtUtc,
    byte[] RowVersion,
    DateTime? ResponseDueAtUtc = null);

public sealed record DealHistoryItemDto(
    Guid Id,
    Guid ActorUserId,
    string ActorDisplayName,
    CompanyType ActorCompanyType,
    string EventType,
    DealStatus? FromStatus,
    DealStatus? ToStatus,
    string Summary,
    DateTime OccurredAtUtc);

public sealed record PrepareDealDocumentRequest(
    string FileName,
    string ContentType,
    long SizeBytes,
    DealDocumentCategory Category = DealDocumentCategory.Other,
    bool IsInternal = false);

public sealed record PrepareDealDocumentResponse(
    Guid DocumentId,
    string StorageKey,
    string UploadUrl,
    string Method,
    DateTime ExpiresAtUtc,
    IReadOnlyDictionary<string, string> RequiredHeaders);

public sealed record DealDocumentDto(
    Guid Id,
    string FileName,
    string ContentType,
    long SizeBytes,
    DealDocumentCategory Category,
    bool IsInternal,
    string UploaderDisplayName,
    string DownloadUrl,
    DateTime UrlExpiresAtUtc,
    DateTime CreatedAtUtc);

public sealed record DealDetailDto(
    DealSummaryDto Summary,
    IReadOnlyList<CrmNoteDto> Notes,
    IReadOnlyList<DealHistoryItemDto> History,
    IReadOnlyList<DealDocumentDto> Documents);

public sealed record MyBusinessPipelineDto(
    int TotalLeads,
    int PendingLeads,
    int AcceptedLeads,
    int TotalDeals,
    int ActiveDeals,
    int ReservedOrContractedDeals,
    int SoldDeals,
    decimal TotalSoldValue,
    PagedResult<LeadSummaryDto> Leads,
    PagedResult<DealSummaryDto> Deals);

using Platform.Modules.Commissions.Domain;
using Platform.Shared.Primitives;

namespace Platform.Modules.Commissions.Application;

public sealed record CreateCommissionPlanRequest(
    string Name,
    string? Description = null,
    Guid? ProjectId = null,
    string? CurrencyCode = "EGP",
    string? EligibilityTerms = null,
    DateTime? EffectiveFromUtc = null,
    DateTime? EffectiveToUtc = null,
    bool IsActive = true);

public sealed record UpdateCommissionPlanRequest(
    string Name,
    string? Description = null,
    Guid? ProjectId = null,
    string? CurrencyCode = "EGP",
    string? EligibilityTerms = null,
    DateTime? EffectiveFromUtc = null,
    DateTime? EffectiveToUtc = null,
    bool IsActive = true,
    byte[]? RowVersion = null);

public sealed record CreateCommissionRuleRequest(
    string Name,
    CommissionRuleScope ScopeType,
    Guid? ProjectId = null,
    Guid? BrokerageTenantId = null,
    byte? UnitType = null,
    Guid? UnitId = null,
    decimal? MinDealValue = null,
    decimal? MaxDealValue = null,
    CommissionCalculationType CalculationType = CommissionCalculationType.Percentage,
    decimal? RatePercent = null,
    decimal? FixedAmount = null,
    bool IsTemporaryOffer = false,
    decimal? BonusRatePercent = null,
    decimal? BonusFixedAmount = null,
    DateTime? OfferStartsAtUtc = null,
    DateTime? OfferEndsAtUtc = null,
    int Priority = 0,
    bool IsActive = true);

public sealed record UpdateCommissionRuleRequest(
    string Name,
    CommissionRuleScope ScopeType,
    Guid? ProjectId = null,
    Guid? BrokerageTenantId = null,
    byte? UnitType = null,
    Guid? UnitId = null,
    decimal? MinDealValue = null,
    decimal? MaxDealValue = null,
    CommissionCalculationType CalculationType = CommissionCalculationType.Percentage,
    decimal? RatePercent = null,
    decimal? FixedAmount = null,
    bool IsTemporaryOffer = false,
    decimal? BonusRatePercent = null,
    decimal? BonusFixedAmount = null,
    DateTime? OfferStartsAtUtc = null,
    DateTime? OfferEndsAtUtc = null,
    int Priority = 0,
    bool IsActive = true);

public sealed record CommissionRuleDto(
    Guid Id,
    Guid CommissionPlanId,
    string Name,
    CommissionRuleScope ScopeType,
    Guid? ProjectId,
    string? ProjectName,
    Guid? BrokerageTenantId,
    string? BrokerageName,
    byte? UnitType,
    Guid? UnitId,
    string? UnitCode,
    decimal? MinDealValue,
    decimal? MaxDealValue,
    CommissionCalculationType CalculationType,
    decimal? RatePercent,
    decimal? FixedAmount,
    bool IsTemporaryOffer,
    decimal? BonusRatePercent,
    decimal? BonusFixedAmount,
    DateTime? OfferStartsAtUtc,
    DateTime? OfferEndsAtUtc,
    int Priority,
    bool IsActive);

public sealed record CommissionPlanDto(
    Guid Id,
    string Name,
    string? Description,
    Guid? ProjectId,
    string? ProjectName,
    string CurrencyCode,
    string? EligibilityTerms,
    DateTime? EffectiveFromUtc,
    DateTime? EffectiveToUtc,
    bool IsActive,
    int RulesCount,
    DateTime CreatedAtUtc,
    byte[] RowVersion);

public sealed record CommissionPlanDetailDto(
    CommissionPlanDto Plan,
    IReadOnlyList<CommissionRuleDto> Rules);

public sealed record PreviewCommissionRequest(
    Guid DealId,
    DateTime? EvaluatedAtUtc = null);

public sealed record CommissionCalculationPreviewDto(
    Guid DealId,
    string DealReference,
    string ProjectName,
    string? UnitCode,
    string BrokerageName,
    decimal DealValue,
    string CurrencyCode,
    Guid? MatchedPlanId,
    string? MatchedPlanName,
    Guid? MatchedBaseRuleId,
    Guid? MatchedOfferRuleId,
    CommissionCalculationType CalculationType,
    decimal? AppliedRatePercent,
    decimal BaseCommissionAmount,
    decimal BonusAmount,
    decimal TotalCommissionAmount,
    bool TemporaryOfferApplied,
    string RuleSummary);

public sealed record CreateCommissionRecordRequest(
    Guid DealId,
    bool UseAutoCalculation = true,
    CommissionCalculationType? OverrideCalculationType = null,
    decimal? OverrideRatePercent = null,
    decimal? OverrideBaseAmount = null,
    decimal? OverrideBonusAmount = null,
    CommissionStatus InitialStatus = CommissionStatus.Pending,
    bool IsDisclosedToBrokerage = true,
    string? EligibilityNotes = null,
    string? InternalFinanceNotes = null);

public sealed record UpdateCommissionRecordRequest(
    decimal BaseCommissionAmount,
    decimal BonusAmount,
    decimal? AppliedRatePercent = null,
    bool IsDisclosedToBrokerage = true,
    string? EligibilityNotes = null,
    string? InternalFinanceNotes = null,
    byte[]? RowVersion = null);

public sealed record TransitionCommissionStatusRequest(
    CommissionStatus TargetStatus,
    string? Reason = null,
    byte[]? RowVersion = null);

public sealed record RecordCommissionPaymentRequest(
    decimal Amount,
    CommissionPaymentMethod PaymentMethod,
    string ReferenceNumber,
    DateTime? PaidAtUtc = null,
    string? SharedNote = null,
    string? InternalFinanceNote = null,
    byte[]? RowVersion = null);

public sealed record CommissionRecordFilter(
    Guid? DeveloperId = null,
    Guid? BrokerageId = null,
    Guid? ProjectId = null,
    Guid? DealId = null,
    CommissionStatus? Status = null,
    string? Search = null,
    int Page = 1,
    int PageSize = 25);

public sealed record CommissionRecordSummaryDto(
    Guid Id,
    string ReferenceCode,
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
    string? AppliedPlanName,
    string? AppliedRuleSummary,
    decimal DealValue,
    CommissionCalculationType CalculationType,
    decimal? AppliedRatePercent,
    decimal BaseCommissionAmount,
    decimal BonusAmount,
    decimal TotalCommissionAmount,
    decimal PaidAmount,
    decimal RemainingAmount,
    string CurrencyCode,
    CommissionStatus Status,
    bool IsDisclosedToBrokerage,
    string? EligibilityNotes,
    string? InternalFinanceNotes,
    string? CancellationReason,
    DateTime? EligibleAtUtc,
    DateTime? ApprovedAtUtc,
    DateTime? PaidInFullAtUtc,
    DateTime CreatedAtUtc,
    byte[] RowVersion);

public sealed record CommissionPaymentDto(
    Guid Id,
    decimal Amount,
    string CurrencyCode,
    CommissionPaymentMethod PaymentMethod,
    string ReferenceNumber,
    DateTime PaidAtUtc,
    string? SharedNote,
    string? InternalFinanceNote,
    string RecordedByDisplayName,
    DateTime CreatedAtUtc);

public sealed record CommissionHistoryItemDto(
    Guid Id,
    string ActorDisplayName,
    string EventType,
    CommissionStatus? FromStatus,
    CommissionStatus? ToStatus,
    decimal? PreviousAmount,
    decimal? NewAmount,
    string Summary,
    bool IsInternalOnly,
    DateTime OccurredAtUtc);

public sealed record CommissionRecordDetailDto(
    CommissionRecordSummaryDto Summary,
    IReadOnlyList<CommissionPaymentDto> Payments,
    IReadOnlyList<CommissionHistoryItemDto> History);

public sealed record CommissionOverviewSummaryDto(
    int TotalRecords,
    int PendingCount,
    int EligibleCount,
    int ApprovedCount,
    int PartiallyPaidCount,
    int PaidCount,
    int CancelledCount,
    decimal TotalCommissionAmount,
    decimal TotalPaidAmount,
    decimal TotalRemainingAmount,
    string CurrencyCode);

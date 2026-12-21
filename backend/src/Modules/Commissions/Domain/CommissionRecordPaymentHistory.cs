using Platform.Shared.Entities;

namespace Platform.Modules.Commissions.Domain;

/// <summary>
/// Developer-owned Commission Record bound to a CRM Deal (PART 7.9 + FR-26 + DOC-08 com.CommissionRecords).
/// All monetary fields use DECIMAL(18,2). Developer controls disclosure and internal finance notes;
/// platform takes 0% cut and never mutates commissions on the Developer's behalf.
/// </summary>
public sealed class CommissionRecord : BaseEntity, IBilateralTenantOwned, IHasRowVersion
{
    public string ReferenceCode { get; private set; } = string.Empty;
    public Guid DealId { get; private set; }
    public string DealReference { get; private set; } = string.Empty;

    public Guid DeveloperTenantId { get; set; }
    public string DeveloperName { get; private set; } = string.Empty;
    public Guid BrokerageTenantId { get; set; }
    public string BrokerageName { get; private set; } = string.Empty;
    public Guid BrokerUserId { get; private set; }
    public string BrokerDisplayName { get; private set; } = string.Empty;

    public Guid ProjectId { get; private set; }
    public string ProjectName { get; private set; } = string.Empty;
    public Guid? UnitId { get; private set; }
    public string? UnitCode { get; private set; }

    public Guid? AppliedPlanId { get; private set; }
    public string? AppliedPlanName { get; private set; }
    public Guid? AppliedRuleId { get; private set; }
    public string? AppliedRuleSummary { get; private set; }

    public decimal DealValue { get; private set; }
    public CommissionCalculationType CalculationType { get; private set; } = CommissionCalculationType.Percentage;
    public decimal? AppliedRatePercent { get; private set; }
    public decimal BaseCommissionAmount { get; private set; }
    public decimal BonusAmount { get; private set; }
    public decimal TotalCommissionAmount { get; private set; }
    public decimal PaidAmount { get; private set; }
    public decimal RemainingAmount { get; private set; }
    public string CurrencyCode { get; private set; } = "EGP";

    public CommissionStatus Status { get; private set; } = CommissionStatus.Pending;
    public bool IsDisclosedToBrokerage { get; private set; } = true;
    public string? EligibilityNotes { get; private set; }
    public string? InternalFinanceNotes { get; private set; }
    public string? CancellationReason { get; private set; }

    public DateTime? EligibleAtUtc { get; private set; }
    public DateTime? ApprovedAtUtc { get; private set; }
    public Guid? ApprovedByUserId { get; private set; }
    public DateTime? PaidInFullAtUtc { get; private set; }
    public DateTime? CancelledAtUtc { get; private set; }

    public byte[] RowVersion { get; set; } = [];

    public List<CommissionPayment> Payments { get; } = [];
    public List<CommissionHistory> History { get; } = [];

    private CommissionRecord() { }

    public static CommissionRecord Create(
        string referenceCode,
        Guid dealId,
        string dealReference,
        Guid developerTenantId,
        string developerName,
        Guid brokerageTenantId,
        string brokerageName,
        Guid brokerUserId,
        string brokerDisplayName,
        Guid projectId,
        string projectName,
        Guid? unitId,
        string? unitCode,
        Guid? appliedPlanId,
        string? appliedPlanName,
        Guid? appliedRuleId,
        string? appliedRuleSummary,
        decimal dealValue,
        CommissionCalculationType calculationType,
        decimal? appliedRatePercent,
        decimal baseCommissionAmount,
        decimal bonusAmount,
        string currencyCode,
        CommissionStatus initialStatus,
        bool isDisclosedToBrokerage,
        string? eligibilityNotes,
        string? internalFinanceNotes,
        Guid actorUserId,
        DateTime utcNow)
    {
        var baseRounded = RoundMoney(baseCommissionAmount);
        var bonusRounded = RoundMoney(bonusAmount);
        var total = RoundMoney(baseRounded + bonusRounded);

        var rec = new CommissionRecord
        {
            ReferenceCode = referenceCode.Trim(),
            DealId = dealId,
            DealReference = dealReference.Trim(),
            DeveloperTenantId = developerTenantId,
            DeveloperName = TrimTo(developerName, 200),
            BrokerageTenantId = brokerageTenantId,
            BrokerageName = TrimTo(brokerageName, 200),
            BrokerUserId = brokerUserId,
            BrokerDisplayName = TrimTo(brokerDisplayName, 160),
            ProjectId = projectId,
            ProjectName = TrimTo(projectName, 200),
            UnitId = unitId,
            UnitCode = TrimOptional(unitCode, 80),
            AppliedPlanId = appliedPlanId,
            AppliedPlanName = TrimOptional(appliedPlanName, 200),
            AppliedRuleId = appliedRuleId,
            AppliedRuleSummary = TrimOptional(appliedRuleSummary, 300),
            DealValue = RoundMoney(dealValue),
            CalculationType = calculationType,
            AppliedRatePercent = appliedRatePercent,
            BaseCommissionAmount = baseRounded,
            BonusAmount = bonusRounded,
            TotalCommissionAmount = total,
            PaidAmount = 0m,
            RemainingAmount = total,
            CurrencyCode = string.IsNullOrWhiteSpace(currencyCode) ? "EGP" : currencyCode.Trim().ToUpperInvariant()[..Math.Min(3, currencyCode.Trim().Length)],
            Status = initialStatus,
            IsDisclosedToBrokerage = isDisclosedToBrokerage,
            EligibilityNotes = TrimOptional(eligibilityNotes, 1500),
            InternalFinanceNotes = TrimOptional(internalFinanceNotes, 2000),
            EligibleAtUtc = initialStatus is CommissionStatus.Eligible or CommissionStatus.Approved ? utcNow : null,
            ApprovedAtUtc = initialStatus == CommissionStatus.Approved ? utcNow : null,
            ApprovedByUserId = initialStatus == CommissionStatus.Approved ? actorUserId : null
        };

        return rec;
    }

    public bool TryAdjustTerms(
        decimal baseCommissionAmount,
        decimal bonusAmount,
        decimal? appliedRatePercent,
        bool isDisclosedToBrokerage,
        string? eligibilityNotes,
        string? internalFinanceNotes)
    {
        var baseRounded = RoundMoney(baseCommissionAmount);
        var bonusRounded = RoundMoney(bonusAmount);
        var nextTotal = RoundMoney(baseRounded + bonusRounded);
        if (nextTotal < PaidAmount) return false;

        BaseCommissionAmount = baseRounded;
        BonusAmount = bonusRounded;
        AppliedRatePercent = appliedRatePercent;
        TotalCommissionAmount = nextTotal;
        RemainingAmount = RoundMoney(nextTotal - PaidAmount);
        IsDisclosedToBrokerage = isDisclosedToBrokerage;
        EligibilityNotes = TrimOptional(eligibilityNotes, 1500);
        InternalFinanceNotes = TrimOptional(internalFinanceNotes, 2000);
        return true;
    }

    public void MarkEligible(DateTime utcNow)
    {
        Status = CommissionStatus.Eligible;
        EligibleAtUtc ??= utcNow;
    }

    public void MarkApproved(Guid approvedByUserId, DateTime utcNow)
    {
        Status = CommissionStatus.Approved;
        EligibleAtUtc ??= utcNow;
        ApprovedAtUtc = utcNow;
        ApprovedByUserId = approvedByUserId;
    }

    public void MarkCancelled(string reason, DateTime utcNow)
    {
        Status = CommissionStatus.Cancelled;
        CancellationReason = TrimTo(reason, 1000);
        CancelledAtUtc = utcNow;
    }

    public bool CanRecordPayment(decimal amount)
    {
        if (Status is not (CommissionStatus.Approved or CommissionStatus.PartiallyPaid)) return false;
        var rounded = RoundMoney(amount);
        return rounded > 0m && rounded <= RemainingAmount;
    }

    public void ApplyPayment(decimal amount, DateTime paidAtUtc)
    {
        var rounded = RoundMoney(amount);
        PaidAmount = RoundMoney(PaidAmount + rounded);
        RemainingAmount = RoundMoney(TotalCommissionAmount - PaidAmount);
        if (RemainingAmount == 0m)
        {
            Status = CommissionStatus.Paid;
            PaidInFullAtUtc = paidAtUtc;
        }
        else
        {
            Status = CommissionStatus.PartiallyPaid;
        }
    }

    public static decimal RoundMoney(decimal value)
        => Math.Round(value, 2, MidpointRounding.AwayFromZero);

    private static string TrimTo(string value, int max)
    {
        var trimmed = value.Trim();
        return trimmed.Length <= max ? trimmed : trimmed[..max];
    }

    private static string? TrimOptional(string? value, int max)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var trimmed = value.Trim();
        return trimmed.Length <= max ? trimmed : trimmed[..max];
    }
}

/// <summary>
/// Individual payout transaction logged by the Developer against a CommissionRecord (com.CommissionPayments).
/// Supports partial and final payouts with strict DECIMAL(18,2) reconciliation.
/// </summary>
public sealed class CommissionPayment : BaseEntity, IBilateralTenantOwned
{
    public Guid CommissionRecordId { get; private set; }
    public CommissionRecord? CommissionRecord { get; private set; }
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public bool IsDisclosedToBrokerage { get; private set; } = true;

    public decimal Amount { get; private set; }
    public string CurrencyCode { get; private set; } = "EGP";
    public CommissionPaymentMethod PaymentMethod { get; private set; } = CommissionPaymentMethod.BankTransfer;
    public string ReferenceNumber { get; private set; } = string.Empty;
    public DateTime PaidAtUtc { get; private set; }
    public string? SharedNote { get; private set; }
    public string? InternalFinanceNote { get; private set; }
    public Guid RecordedByUserId { get; private set; }
    public string RecordedByDisplayName { get; private set; } = string.Empty;

    private CommissionPayment() { }

    public static CommissionPayment Create(
        Guid commissionRecordId,
        Guid developerTenantId,
        Guid brokerageTenantId,
        bool isDisclosedToBrokerage,
        decimal amount,
        string currencyCode,
        CommissionPaymentMethod paymentMethod,
        string referenceNumber,
        DateTime paidAtUtc,
        string? sharedNote,
        string? internalFinanceNote,
        Guid recordedByUserId,
        string recordedByDisplayName)
    {
        return new CommissionPayment
        {
            CommissionRecordId = commissionRecordId,
            DeveloperTenantId = developerTenantId,
            BrokerageTenantId = brokerageTenantId,
            IsDisclosedToBrokerage = isDisclosedToBrokerage,
            Amount = CommissionRecord.RoundMoney(amount),
            CurrencyCode = currencyCode,
            PaymentMethod = paymentMethod,
            ReferenceNumber = referenceNumber.Trim()[..Math.Min(120, referenceNumber.Trim().Length)],
            PaidAtUtc = paidAtUtc,
            SharedNote = string.IsNullOrWhiteSpace(sharedNote) ? null : sharedNote.Trim()[..Math.Min(1000, sharedNote.Trim().Length)],
            InternalFinanceNote = string.IsNullOrWhiteSpace(internalFinanceNote) ? null : internalFinanceNote.Trim()[..Math.Min(1500, internalFinanceNote.Trim().Length)],
            RecordedByUserId = recordedByUserId,
            RecordedByDisplayName = recordedByDisplayName.Trim()[..Math.Min(160, recordedByDisplayName.Trim().Length)]
        };
    }

    public void SetDisclosure(bool isDisclosed) => IsDisclosedToBrokerage = isDisclosed;
}

/// <summary>
/// Immutable append-only audit timeline for every CommissionRecord event (com.CommissionHistory).
/// </summary>
public sealed class CommissionHistory : BaseEntity, IBilateralTenantOwned
{
    public Guid CommissionRecordId { get; private set; }
    public CommissionRecord? CommissionRecord { get; private set; }
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }

    public Guid ActorUserId { get; private set; }
    public string ActorDisplayName { get; private set; } = string.Empty;
    public string EventType { get; private set; } = string.Empty;
    public CommissionStatus? FromStatus { get; private set; }
    public CommissionStatus? ToStatus { get; private set; }
    public decimal? PreviousAmount { get; private set; }
    public decimal? NewAmount { get; private set; }
    public string Summary { get; private set; } = string.Empty;
    public bool IsInternalOnly { get; private set; }
    public DateTime OccurredAtUtc { get; private set; }

    private CommissionHistory() { }

    public static CommissionHistory Create(
        Guid commissionRecordId,
        Guid developerTenantId,
        Guid brokerageTenantId,
        Guid actorUserId,
        string actorDisplayName,
        string eventType,
        CommissionStatus? fromStatus,
        CommissionStatus? toStatus,
        decimal? previousAmount,
        decimal? newAmount,
        string summary,
        bool isInternalOnly,
        DateTime occurredAtUtc)
    {
        return new CommissionHistory
        {
            CommissionRecordId = commissionRecordId,
            DeveloperTenantId = developerTenantId,
            BrokerageTenantId = brokerageTenantId,
            ActorUserId = actorUserId,
            ActorDisplayName = actorDisplayName.Trim()[..Math.Min(160, actorDisplayName.Trim().Length)],
            EventType = eventType.Trim()[..Math.Min(80, eventType.Trim().Length)],
            FromStatus = fromStatus,
            ToStatus = toStatus,
            PreviousAmount = previousAmount.HasValue ? CommissionRecord.RoundMoney(previousAmount.Value) : null,
            NewAmount = newAmount.HasValue ? CommissionRecord.RoundMoney(newAmount.Value) : null,
            Summary = summary.Trim()[..Math.Min(600, summary.Trim().Length)],
            IsInternalOnly = isInternalOnly,
            OccurredAtUtc = occurredAtUtc
        };
    }
}

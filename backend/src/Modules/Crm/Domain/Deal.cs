using Platform.Shared.Entities;

namespace Platform.Modules.Crm.Domain;

/// <summary>
/// Full 11-stage Deal entity (PART 7.8 + FR-25).
/// Financial value strictly uses DECIMAL(18,2). Developer retains 100% commercial sovereignty (0% platform cut).
/// </summary>
public sealed class Deal : BaseEntity, IBilateralTenantOwned
{
    public string DealReference { get; private set; } = string.Empty;
    public Guid? LeadId { get; private set; }
    public string? LeadReferenceCode { get; private set; }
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

    public string CustomerFullName { get; private set; } = string.Empty;
    public string CustomerPhone { get; private set; } = string.Empty;

    public decimal DealValue { get; private set; }
    public string CurrencyCode { get; private set; } = "EGP";
    public string? DisclosedCommissionNote { get; private set; }

    public DealStatus Status { get; private set; } = DealStatus.Accepted;
    public string? StatusReason { get; private set; }
    public Guid? ResponsibleEmployeeUserId { get; private set; }
    public string? ResponsibleEmployeeDisplayName { get; private set; }

    /// <summary>A developer answers a deal that a broker offered within this time.</summary>
    public const int ResponseDays = 7;

    public DateTime? ReservedAtUtc { get; private set; }
    public DateTime? ContractedAtUtc { get; private set; }
    public DateTime? ClosedAtUtc { get; private set; }

    /// <summary>When the developer should have answered a deal that a broker offered. Null once they did.</summary>
    public DateTime? ResponseDueAtUtc { get; private set; }

    /// <summary>When the developer gets the next reminder about a deal that still waits.</summary>
    public DateTime? RemindDeveloperAtUtc { get; private set; }
    public string? LastNotePreview { get; private set; }
    public DateTime LastActivityAtUtc { get; private set; }
    public byte[] RowVersion { get; private set; } = [];

    public List<DealNote> Notes { get; } = [];
    public List<DealHistory> History { get; } = [];
    public List<DealDocument> Documents { get; } = [];

    private Deal() { }

    public static Deal Create(
        string dealReference,
        Guid? leadId,
        string? leadReferenceCode,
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
        string customerFullName,
        string customerPhone,
        decimal dealValue,
        string? currencyCode,
        string? disclosedCommissionNote,
        DealStatus initialStatus,
        Guid? responsibleEmployeeUserId,
        string? responsibleEmployeeDisplayName,
        DateTime utcNow)
    {
        var deal = new Deal
        {
            DealReference = dealReference.Trim(),
            LeadId = leadId,
            LeadReferenceCode = leadReferenceCode?.Trim(),
            DeveloperTenantId = developerTenantId,
            DeveloperName = TrimTo(developerName, 200),
            BrokerageTenantId = brokerageTenantId,
            BrokerageName = TrimTo(brokerageName, 200),
            BrokerUserId = brokerUserId,
            BrokerDisplayName = TrimTo(brokerDisplayName, 160),
            ProjectId = projectId,
            ProjectName = TrimTo(projectName, 200),
            UnitId = unitId,
            UnitCode = unitCode is null ? null : TrimTo(unitCode, 80),
            CustomerFullName = TrimTo(customerFullName, 160),
            CustomerPhone = TrimTo(customerPhone, 40),
            DealValue = Math.Max(0m, decimal.Round(dealValue, 2)),
            CurrencyCode = string.IsNullOrWhiteSpace(currencyCode) ? "EGP" : TrimTo(currencyCode.ToUpperInvariant(), 10),
            DisclosedCommissionNote = string.IsNullOrWhiteSpace(disclosedCommissionNote) ? null : TrimTo(disclosedCommissionNote, 300),
            Status = initialStatus,
            ResponsibleEmployeeUserId = responsibleEmployeeUserId,
            ResponsibleEmployeeDisplayName = responsibleEmployeeDisplayName is null ? null : TrimTo(responsibleEmployeeDisplayName, 160),
            LastActivityAtUtc = utcNow,
            CreatedAtUtc = utcNow
        };

        deal.StampMilestoneDates(initialStatus, utcNow);
        return deal;
    }

    public void MoveToBroker(Guid userId, string displayName, DateTime utcNow)
    {
        BrokerUserId = userId;
        BrokerDisplayName = TrimTo(displayName, 160);
        UpdatedAtUtc = utcNow;
    }

    /// <summary>The first reminder goes out when a quarter of the time is left.</summary>
    public void ExpectAnswer(DateTime utcNow)
    {
        ResponseDueAtUtc = utcNow.AddDays(ResponseDays);
        RemindDeveloperAtUtc = utcNow.AddDays(ResponseDays * 0.75);
    }

    /// <summary>The second and last reminder goes out when the time is over.</summary>
    public void MarkDeveloperReminded(DateTime utcNow) => RemindDeveloperAtUtc = ResponseDueAtUtc > utcNow ? ResponseDueAtUtc : null;

    public bool HoldsUnit => UnitId.HasValue && ReservedAtUtc.HasValue && Status is (DealStatus.Reserved or DealStatus.Contracted);

    public void TransitionStatus(DealStatus nextStatus, string? reason, DateTime utcNow)
    {
        ResponseDueAtUtc = null;
        RemindDeveloperAtUtc = null;
        Status = nextStatus;
        StatusReason = string.IsNullOrWhiteSpace(reason) ? null : TrimTo(reason, 500);
        StampMilestoneDates(nextStatus, utcNow);
        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void UpdateDetails(
        Guid? unitId,
        string? unitCode,
        decimal dealValue,
        string? currencyCode,
        string? disclosedCommissionNote,
        Guid? responsibleEmployeeUserId,
        string? responsibleEmployeeDisplayName,
        DateTime utcNow)
    {
        UnitId = unitId;
        UnitCode = unitCode is null ? null : TrimTo(unitCode, 80);
        DealValue = Math.Max(0m, decimal.Round(dealValue, 2));
        if (!string.IsNullOrWhiteSpace(currencyCode))
        {
            CurrencyCode = TrimTo(currencyCode.ToUpperInvariant(), 10);
        }

        DisclosedCommissionNote = string.IsNullOrWhiteSpace(disclosedCommissionNote) ? null : TrimTo(disclosedCommissionNote, 300);
        if (responsibleEmployeeUserId.HasValue)
        {
            ResponsibleEmployeeUserId = responsibleEmployeeUserId;
            ResponsibleEmployeeDisplayName = responsibleEmployeeDisplayName is null ? null : TrimTo(responsibleEmployeeDisplayName, 160);
        }

        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void RecordNotePreview(string preview, bool isInternal, DateTime utcNow)
    {
        if (!isInternal)
        {
            LastNotePreview = TrimTo(preview, 240);
        }

        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    private void StampMilestoneDates(DealStatus status, DateTime utcNow)
    {
        if (status == DealStatus.Reserved) ReservedAtUtc ??= utcNow;
        if (status == DealStatus.Contracted) ContractedAtUtc ??= utcNow;
        if (status is DealStatus.Sold or DealStatus.Lost or DealStatus.Rejected) ClosedAtUtc = utcNow;
    }

    private static string TrimTo(string value, int maxLen)
    {
        var trimmed = value.Trim();
        return trimmed.Length <= maxLen ? trimmed : trimmed[..maxLen];
    }
}

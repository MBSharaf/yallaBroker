using Platform.Shared.Entities;

namespace Platform.Modules.Crm.Domain;

/// <summary>
/// Customer Information Lead (CIL) registered between a Brokerage and a Developer.
/// Carries an immutable ReferenceCode and SubmittedAtUtc timestamp receipt (FR-24).
/// Core customer fields lock automatically for broker edits once Status moves beyond Pending / UpdateRequested.
/// </summary>
public sealed class Lead : BaseEntity, IBilateralTenantOwned
{
    public string ReferenceCode { get; private set; } = string.Empty;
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
    public string? CustomerEmail { get; private set; }
    public decimal? CustomerBudget { get; private set; }
    public string CurrencyCode { get; private set; } = "EGP";
    public string LeadSource { get; private set; } = "Broker Network";

    /// <summary>Immutable UTC registration timestamp — NEVER modified after initial registration.</summary>
    public DateTime SubmittedAtUtc { get; private set; }

    public LeadStatus Status { get; private set; } = LeadStatus.Pending;

    /// <summary>Until then no other company can register this client on this project. Null when there is no end date or no hold.</summary>
    public DateTime? ProtectedUntilUtc { get; private set; }

    /// <summary>When the developer should have answered. Null once they did.</summary>
    public DateTime? ResponseDueAtUtc { get; private set; }

    /// <summary>When the developer gets the next reminder about a client that still waits. Null after the last one.</summary>
    public DateTime? RemindDeveloperAtUtc { get; private set; }
    public string? RejectionReason { get; private set; }
    public string? UpdateRequestMessage { get; private set; }
    public Guid? AssignedEmployeeUserId { get; private set; }
    public string? AssignedEmployeeDisplayName { get; private set; }
    public Guid? ConvertedDealId { get; private set; }
    public string? LastNotePreview { get; private set; }
    public DateTime LastActivityAtUtc { get; private set; }
    public byte[] RowVersion { get; private set; } = [];

    public List<LeadNote> Notes { get; } = [];
    public List<LeadHistory> History { get; } = [];

    private Lead() { }

    public static Lead Register(
        string referenceCode,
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
        string? customerEmail,
        decimal? customerBudget,
        string? currencyCode,
        string? leadSource,
        DateTime submittedAtUtc)
    {
        return new Lead
        {
            ReferenceCode = referenceCode.Trim(),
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
            CustomerEmail = string.IsNullOrWhiteSpace(customerEmail) ? null : TrimTo(customerEmail, 200),
            CustomerBudget = customerBudget,
            CurrencyCode = string.IsNullOrWhiteSpace(currencyCode) ? "EGP" : TrimTo(currencyCode.ToUpperInvariant(), 10),
            LeadSource = string.IsNullOrWhiteSpace(leadSource) ? "Broker Network" : TrimTo(leadSource, 100),
            SubmittedAtUtc = submittedAtUtc,
            Status = LeadStatus.Pending,
            LastActivityAtUtc = submittedAtUtc,
            CreatedAtUtc = submittedAtUtc
        };
    }

    public void Protect(DateTime? untilUtc) => ProtectedUntilUtc = untilUtc;

    /// <summary>The reminder goes out when a quarter of the time is left.</summary>
    public void ExpectAnswerWithin(int hours, DateTime utcNow)
    {
        ResponseDueAtUtc = utcNow.AddHours(hours);
        RemindDeveloperAtUtc = utcNow.AddHours(hours * 0.75);
    }

    /// <summary>The second and last reminder goes out when the time is over.</summary>
    public void MarkDeveloperReminded(DateTime utcNow) => RemindDeveloperAtUtc = ResponseDueAtUtc > utcNow ? ResponseDueAtUtc : null;

    private void StopWaitingForAnswer()
    {
        ResponseDueAtUtc = null;
        RemindDeveloperAtUtc = null;
    }

    public void MoveToBroker(Guid userId, string displayName, DateTime utcNow)
    {
        BrokerUserId = userId;
        BrokerDisplayName = TrimTo(displayName, 160);
        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public bool CanBrokerEditCoreFields() => Status is LeadStatus.Pending or LeadStatus.UpdateRequested;

    public void UpdateCoreByBroker(
        string customerFullName,
        string customerPhone,
        string? customerEmail,
        decimal? customerBudget,
        string? leadSource,
        DateTime utcNow)
    {
        if (!CanBrokerEditCoreFields())
        {
            throw new InvalidOperationException("Core lead data is locked after developer acceptance or terminal decision.");
        }

        CustomerFullName = TrimTo(customerFullName, 160);
        CustomerPhone = TrimTo(customerPhone, 40);
        CustomerEmail = string.IsNullOrWhiteSpace(customerEmail) ? null : TrimTo(customerEmail, 200);
        CustomerBudget = customerBudget;
        if (!string.IsNullOrWhiteSpace(leadSource))
        {
            LeadSource = TrimTo(leadSource, 100);
        }

        // Re-submit for developer review if broker answered an update request
        if (Status == LeadStatus.UpdateRequested)
        {
            Status = LeadStatus.Pending;
            UpdateRequestMessage = null;
        }

        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void UpdateByDeveloper(
        string customerFullName,
        string customerPhone,
        string? customerEmail,
        decimal? customerBudget,
        string? leadSource,
        Guid? unitId,
        string? unitCode,
        DateTime utcNow)
    {
        CustomerFullName = TrimTo(customerFullName, 160);
        CustomerPhone = TrimTo(customerPhone, 40);
        CustomerEmail = string.IsNullOrWhiteSpace(customerEmail) ? null : TrimTo(customerEmail, 200);
        CustomerBudget = customerBudget;
        if (!string.IsNullOrWhiteSpace(leadSource))
        {
            LeadSource = TrimTo(leadSource, 100);
        }

        UnitId = unitId;
        UnitCode = unitCode is null ? null : TrimTo(unitCode, 80);
        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void MarkUnderReview(DateTime utcNow)
    {
        StopWaitingForAnswer();
        Status = LeadStatus.UnderReview;
        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void Accept(DateTime utcNow)
    {
        StopWaitingForAnswer();
        Status = LeadStatus.Accepted;
        RejectionReason = null;
        UpdateRequestMessage = null;
        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void Reject(string reason, DateTime utcNow)
    {
        StopWaitingForAnswer();
        Status = LeadStatus.Rejected;
        RejectionReason = TrimTo(reason, 500);
        UpdateRequestMessage = null;
        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void RequestUpdate(string message, DateTime utcNow)
    {
        StopWaitingForAnswer();
        Status = LeadStatus.UpdateRequested;
        UpdateRequestMessage = TrimTo(message, 500);
        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void AssignEmployee(Guid employeeUserId, string employeeDisplayName, DateTime utcNow)
    {
        AssignedEmployeeUserId = employeeUserId;
        AssignedEmployeeDisplayName = TrimTo(employeeDisplayName, 160);
        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void MarkConverted(Guid dealId, DateTime utcNow)
    {
        StopWaitingForAnswer();
        ConvertedDealId = dealId;
        Status = LeadStatus.Converted;
        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void Archive(DateTime utcNow)
    {
        StopWaitingForAnswer();
        Status = LeadStatus.Archived;
        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void RecordNotePreview(string preview, bool isInternal, DateTime utcNow)
    {
        // Never overwrite public LastNotePreview with a Developer's secret internal note!
        if (!isInternal)
        {
            LastNotePreview = TrimTo(preview, 240);
        }

        LastActivityAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    private static string TrimTo(string value, int maxLen)
    {
        var trimmed = value.Trim();
        return trimmed.Length <= maxLen ? trimmed : trimmed[..maxLen];
    }
}

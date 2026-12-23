using Platform.Shared.Entities;

namespace Platform.Modules.Crm.Domain;

public enum UnitHoldStatus : byte
{
    Requested = 1,
    Active = 2,
    Refused = 3,
    Released = 4,
    Ended = 5,
    TurnedIntoDeal = 6
}

/// <summary>A brokerage asks a developer to keep a unit for a client for some hours. The developer decides.</summary>
public sealed class UnitHold : BaseEntity, IBilateralTenantOwned
{
    public const int MaxHours = 168;

    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public string DeveloperName { get; private set; } = string.Empty;
    public string BrokerageName { get; private set; } = string.Empty;
    public Guid RequestedByUserId { get; private set; }
    public string RequestedByName { get; private set; } = string.Empty;
    public Guid ProjectId { get; private set; }
    public string ProjectName { get; private set; } = string.Empty;
    public Guid UnitId { get; private set; }
    public string UnitCode { get; private set; } = string.Empty;
    public Guid? LeadId { get; private set; }
    public string? CustomerFullName { get; private set; }
    public int Hours { get; private set; }
    public string? Note { get; private set; }
    public UnitHoldStatus Status { get; private set; } = UnitHoldStatus.Requested;
    public string? DecisionReason { get; private set; }
    public string? DecidedByName { get; private set; }
    public DateTime? DecidedAtUtc { get; private set; }
    public DateTime? EndsAtUtc { get; private set; }
    public byte[] RowVersion { get; private set; } = [];

    private UnitHold() { }

    public static UnitHold Request(
        (Guid Id, string Name) developer, (Guid Id, string Name) brokerage, (Guid Id, string Name) requester,
        (Guid Id, string Name) project, (Guid Id, string Code) unit,
        Guid? leadId, string? customerFullName, int hours, string? note, DateTime utcNow) => new()
        {
            DeveloperTenantId = developer.Id,
            DeveloperName = developer.Name,
            BrokerageTenantId = brokerage.Id,
            BrokerageName = brokerage.Name,
            RequestedByUserId = requester.Id,
            RequestedByName = requester.Name,
            ProjectId = project.Id,
            ProjectName = project.Name,
            UnitId = unit.Id,
            UnitCode = unit.Code,
            LeadId = leadId,
            CustomerFullName = customerFullName,
            Hours = hours,
            Note = string.IsNullOrWhiteSpace(note) ? null : note.Trim(),
            CreatedAtUtc = utcNow
        };

    public void Approve(string deciderName, DateTime utcNow)
    {
        Decide(UnitHoldStatus.Active, deciderName, null, utcNow);
        EndsAtUtc = utcNow.AddHours(Hours);
    }

    public void Refuse(string deciderName, string reason, DateTime utcNow) => Decide(UnitHoldStatus.Refused, deciderName, reason, utcNow);

    public void Release(string byName, DateTime utcNow) => Decide(UnitHoldStatus.Released, byName, null, utcNow);

    public void End(DateTime utcNow) => Close(UnitHoldStatus.Ended, utcNow);

    public void TurnIntoDeal(DateTime utcNow) => Close(UnitHoldStatus.TurnedIntoDeal, utcNow);

    private void Decide(UnitHoldStatus status, string byName, string? reason, DateTime utcNow)
    {
        Status = status;
        DecidedByName = byName;
        DecisionReason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim();
        DecidedAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    private void Close(UnitHoldStatus status, DateTime utcNow)
    {
        Status = status;
        UpdatedAtUtc = utcNow;
    }
}

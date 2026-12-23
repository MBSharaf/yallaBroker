using Platform.Shared.Entities;

namespace Platform.Modules.Catalog.Domain;

/// <summary>How far a unit price may drop before a manager has to agree. No row means no limit.</summary>
public sealed class PriceRule : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }

    /// <summary>Null switches the limit off.</summary>
    public int? MaxDropPercent { get; private set; }

    private PriceRule() { }

    public static PriceRule For(Guid tenantId) => new() { TenantId = tenantId };

    public void Set(int? maxDropPercent) => MaxDropPercent = maxDropPercent;
}

public enum PriceApprovalStatus : byte
{
    Waiting = 1,
    Approved = 2,
    Refused = 3
}

/// <summary>An employee asks a manager to agree to a price below the limit. The unit keeps its price until then.</summary>
public sealed class PriceApproval : BaseEntity, ITenantOwned, IHasRowVersion
{
    public const int MaxTextLength = 500;

    public Guid TenantId { get; set; }
    public Guid UnitId { get; private set; }
    public decimal CurrentPrice { get; private set; }
    public decimal NewPrice { get; private set; }
    public string? Note { get; private set; }
    public Guid RequestedByUserId { get; private set; }
    public PriceApprovalStatus Status { get; private set; } = PriceApprovalStatus.Waiting;
    public Guid? DecidedByUserId { get; private set; }
    public DateTime? DecidedAtUtc { get; private set; }
    public string? DecisionReason { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    public Unit? Unit { get; private set; }

    private PriceApproval() { }

    public static PriceApproval Ask(Unit unit, decimal newPrice, string? note, Guid userId, DateTime utcNow) => new()
    {
        TenantId = unit.TenantId,
        UnitId = unit.Id,
        CurrentPrice = unit.Price,
        NewPrice = newPrice,
        Note = Text.OrNull(note),
        RequestedByUserId = userId,
        CreatedAtUtc = utcNow
    };

    public void Decide(bool approve, string? reason, Guid userId, DateTime utcNow)
    {
        Status = approve ? PriceApprovalStatus.Approved : PriceApprovalStatus.Refused;
        DecisionReason = Text.OrNull(reason);
        DecidedByUserId = userId;
        DecidedAtUtc = utcNow;
    }
}

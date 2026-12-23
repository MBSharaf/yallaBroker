using Platform.Shared.Entities;

namespace Platform.Modules.Commissions.Domain;

/// <summary>A brokerage says that a commission is wrong, and the developer answers. Neither side changes the amount from here.</summary>
public sealed class CommissionObjection : BaseEntity, IBilateralTenantOwned
{
    public const int MaxLength = 1000;

    public Guid CommissionRecordId { get; private set; }
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public Guid OpenedByUserId { get; private set; }
    public string OpenedByName { get; private set; } = string.Empty;
    public string Message { get; private set; } = string.Empty;
    public string? Reply { get; private set; }
    public string? RepliedByName { get; private set; }
    public DateTime? RepliedAtUtc { get; private set; }

    private CommissionObjection() { }

    public static CommissionObjection Open(CommissionRecord record, Guid userId, string userName, string message, DateTime utcNow) => new()
    {
        CommissionRecordId = record.Id,
        DeveloperTenantId = record.DeveloperTenantId,
        BrokerageTenantId = record.BrokerageTenantId,
        OpenedByUserId = userId,
        OpenedByName = userName,
        Message = message.Trim(),
        CreatedAtUtc = utcNow
    };

    public void Answer(string userName, string reply, DateTime utcNow)
    {
        Reply = reply.Trim();
        RepliedByName = userName;
        RepliedAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }
}

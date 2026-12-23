using Platform.Shared.Entities;

namespace Platform.Modules.Crm.Domain;

/// <summary>A reminder that an employee sets on a client. It belongs to one company, and the other company never sees it.</summary>
public sealed class LeadFollowUp : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public Guid LeadId { get; private set; }
    public string LeadReferenceCode { get; private set; } = string.Empty;
    public string CustomerFullName { get; private set; } = string.Empty;
    public Guid AssignedUserId { get; private set; }
    public string AssignedDisplayName { get; private set; } = string.Empty;
    public string Title { get; private set; } = string.Empty;
    public DateTime DueAtUtc { get; private set; }
    public DateTime? RemindedAtUtc { get; private set; }
    public DateTime? DoneAtUtc { get; private set; }

    private LeadFollowUp() { }

    public static LeadFollowUp Plan(Guid tenantId, Lead lead, Guid assignedUserId, string assignedName, string title, DateTime dueAtUtc, DateTime utcNow) => new()
    {
        TenantId = tenantId,
        LeadId = lead.Id,
        LeadReferenceCode = lead.ReferenceCode,
        CustomerFullName = lead.CustomerFullName,
        AssignedUserId = assignedUserId,
        AssignedDisplayName = assignedName.Trim(),
        Title = title.Trim(),
        DueAtUtc = dueAtUtc,
        CreatedAtUtc = utcNow
    };

    public void MarkReminded(DateTime utcNow) => RemindedAtUtc = utcNow;

    public void Complete(DateTime utcNow) => DoneAtUtc ??= utcNow;

    public void MoveTo(Guid userId, string displayName)
    {
        AssignedUserId = userId;
        AssignedDisplayName = displayName.Trim();
    }
}

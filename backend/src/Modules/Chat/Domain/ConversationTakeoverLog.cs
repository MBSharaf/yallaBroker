using Platform.Shared.Entities;

namespace Platform.Modules.Chat.Domain;

public sealed class ConversationTakeoverLog : BaseEntity, IBilateralTenantOwned
{
    public Guid ConversationId { get; private set; }
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public Guid EmployeeUserId { get; private set; }
    public string EmployeeDisplayName { get; private set; } = string.Empty;
    public DateTime StartedAtUtc { get; private set; }
    public DateTime? EndedAtUtc { get; private set; }
    public string? HandbackReason { get; private set; }

    public Conversation? Conversation { get; private set; }

    private ConversationTakeoverLog() { }

    public static ConversationTakeoverLog Start(
        Guid conversationId,
        Guid developerTenantId,
        Guid brokerageTenantId,
        Guid employeeUserId,
        string employeeDisplayName,
        DateTime utcNow)
    {
        return new ConversationTakeoverLog
        {
            ConversationId = conversationId,
            DeveloperTenantId = developerTenantId,
            BrokerageTenantId = brokerageTenantId,
            EmployeeUserId = employeeUserId,
            EmployeeDisplayName = employeeDisplayName.Trim(),
            StartedAtUtc = utcNow,
            CreatedAtUtc = utcNow
        };
    }

    public void End(DateTime utcNow, string? reason)
    {
        EndedAtUtc = utcNow;
        HandbackReason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim()[..Math.Min(reason.Trim().Length, 400)];
        UpdatedAtUtc = utcNow;
    }
}

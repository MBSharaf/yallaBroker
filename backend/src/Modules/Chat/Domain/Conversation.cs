using Platform.Shared.Entities;

namespace Platform.Modules.Chat.Domain;

public sealed class Conversation : BaseEntity, IBilateralTenantOwned
{
    private const int MaxPreviewLength = 240;

    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public Guid BrokerUserId { get; private set; }
    public string BrokerDisplayName { get; private set; } = string.Empty;
    public string BrokerageName { get; private set; } = string.Empty;
    public string DeveloperName { get; private set; } = string.Empty;

    public Guid? ContextProjectId { get; private set; }
    public string? ContextProjectName { get; private set; }
    public Guid? ContextUnitId { get; private set; }
    public string? ContextUnitCode { get; private set; }

    public ConversationState State { get; private set; } = ConversationState.AiActive;
    public Guid? ActiveHumanEmployeeId { get; private set; }
    public string? ActiveHumanDisplayName { get; private set; }
    public DateTime? TakeoverStartedAtUtc { get; private set; }
    public DateTime? TakeoverEndedAtUtc { get; private set; }
    public string? EscalationReason { get; private set; }

    public string? LastMessagePreview { get; private set; }
    public DateTime LastMessageAtUtc { get; private set; }
    public int BrokerUnreadCount { get; private set; }
    public int DeveloperUnreadCount { get; private set; }
    /// <summary>One to five stars from the broker. A later rating replaces the earlier one.</summary>
    public byte? BrokerRating { get; private set; }
    public byte[] RowVersion { get; private set; } = [];

    public List<ChatMessage> Messages { get; } = [];
    public List<ConversationTakeoverLog> TakeoverLogs { get; } = [];

    private Conversation() { }

    public static Conversation Create(
        Guid developerTenantId,
        string developerName,
        Guid brokerageTenantId,
        string brokerageName,
        Guid brokerUserId,
        string brokerDisplayName,
        Guid? contextProjectId,
        string? contextProjectName,
        Guid? contextUnitId,
        string? contextUnitCode,
        DateTime utcNow)
    {
        return new Conversation
        {
            DeveloperTenantId = developerTenantId,
            DeveloperName = TrimTo(developerName, 200),
            BrokerageTenantId = brokerageTenantId,
            BrokerageName = TrimTo(brokerageName, 200),
            BrokerUserId = brokerUserId,
            BrokerDisplayName = TrimTo(brokerDisplayName, 160),
            ContextProjectId = contextProjectId,
            ContextProjectName = contextProjectName is null ? null : TrimTo(contextProjectName, 200),
            ContextUnitId = contextUnitId,
            ContextUnitCode = contextUnitCode is null ? null : TrimTo(contextUnitCode, 80),
            State = ConversationState.AiActive,
            LastMessageAtUtc = utcNow,
            CreatedAtUtc = utcNow
        };
    }

    public void UpdateContext(Guid? projectId, string? projectName, Guid? unitId, string? unitCode, DateTime utcNow)
    {
        if (projectId.HasValue)
        {
            ContextProjectId = projectId;
            ContextProjectName = projectName is null ? null : TrimTo(projectName, 200);
        }

        if (unitId.HasValue)
        {
            ContextUnitId = unitId;
            ContextUnitCode = unitCode is null ? null : TrimTo(unitCode, 80);
        }

        UpdatedAtUtc = utcNow;
    }

    public void RecordMessage(ChatSenderType senderType, string preview, DateTime utcNow)
    {
        LastMessagePreview = TrimTo(preview, MaxPreviewLength);
        LastMessageAtUtc = utcNow;
        UpdatedAtUtc = utcNow;

        if (senderType == ChatSenderType.Broker)
        {
            DeveloperUnreadCount++;
        }
        else if (senderType is ChatSenderType.AiAssistant or ChatSenderType.DeveloperHuman)
        {
            BrokerUnreadCount++;
        }
    }

    public void Rate(byte stars, DateTime utcNow)
    {
        if (stars is < 1 or > 5) throw new ArgumentOutOfRangeException(nameof(stars));
        BrokerRating = stars;
        UpdatedAtUtc = utcNow;
    }

    public void MarkReadByBroker() => BrokerUnreadCount = 0;

    public void MarkReadByDeveloper() => DeveloperUnreadCount = 0;

    public void RequestHumanEscalation(string? reason, DateTime utcNow)
    {
        if (State is ConversationState.Closed or ConversationState.Archived)
        {
            return;
        }

        if (State != ConversationState.HumanActive)
        {
            // Asking again without a reason must not wipe the reason that the employees already see.
            var reasonSoFar = State == ConversationState.WaitingForHuman ? EscalationReason : null;
            State = ConversationState.WaitingForHuman;
            EscalationReason = string.IsNullOrWhiteSpace(reason) ? reasonSoFar : TrimTo(reason, 400);
            UpdatedAtUtc = utcNow;
        }
    }

    public ConversationTakeoverLog StartHumanTakeover(Guid employeeUserId, string employeeDisplayName, DateTime utcNow)
    {
        var cleanName = TrimTo(employeeDisplayName, 160);
        State = ConversationState.HumanActive;
        ActiveHumanEmployeeId = employeeUserId;
        ActiveHumanDisplayName = cleanName;
        TakeoverStartedAtUtc = utcNow;
        TakeoverEndedAtUtc = null;
        UpdatedAtUtc = utcNow;

        return ConversationTakeoverLog.Start(Id, DeveloperTenantId, BrokerageTenantId, employeeUserId, cleanName, utcNow);
    }

    public void HandbackToAi(DateTime utcNow)
    {
        State = ConversationState.AiActive;
        ActiveHumanEmployeeId = null;
        ActiveHumanDisplayName = null;
        TakeoverEndedAtUtc = utcNow;
        EscalationReason = null;
        UpdatedAtUtc = utcNow;
    }

    public void Close(DateTime utcNow)
    {
        if (State == ConversationState.HumanActive && !TakeoverEndedAtUtc.HasValue)
        {
            TakeoverEndedAtUtc = utcNow;
        }

        State = ConversationState.Closed;
        ActiveHumanEmployeeId = null;
        ActiveHumanDisplayName = null;
        UpdatedAtUtc = utcNow;
    }

    public void Archive(DateTime utcNow)
    {
        if (State == ConversationState.HumanActive && !TakeoverEndedAtUtc.HasValue)
        {
            TakeoverEndedAtUtc = utcNow;
        }

        State = ConversationState.Archived;
        ActiveHumanEmployeeId = null;
        ActiveHumanDisplayName = null;
        UpdatedAtUtc = utcNow;
    }

    public void ReopenToAi(DateTime utcNow)
    {
        State = ConversationState.AiActive;
        ActiveHumanEmployeeId = null;
        ActiveHumanDisplayName = null;
        EscalationReason = null;
        UpdatedAtUtc = utcNow;
    }

    private static string TrimTo(string value, int maxLen)
    {
        var trimmed = value.Trim();
        return trimmed.Length <= maxLen ? trimmed : trimmed[..maxLen];
    }
}

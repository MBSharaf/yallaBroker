namespace Platform.Shared.Contracts;

public sealed record DeveloperChatKpiSummary(
    int TotalConversations,
    int NewLast24Hours,
    int AiActiveCount,
    int WaitingForHumanCount,
    int HumanActiveCount,
    int ClosedCount,
    int ArchivedCount);

/// <summary>
/// Read-only cross-module chat metrics owned by Platform.Modules.Chat so Brokerage &amp; Developer Overviews
/// display 100% live conversation counts without referencing ChatDbContext directly.
/// </summary>
public interface IChatMetricsReader
{
    Task<int> GetBrokerConversationCountAsync(
        Guid brokerageTenantId,
        Guid brokerUserId,
        CancellationToken ct = default);

    Task<DeveloperChatKpiSummary> GetDeveloperChatKpisAsync(
        Guid developerTenantId,
        CancellationToken ct = default);
}

/// <summary>
/// Read-only developer support staff lookup owned by Teams/Identity so Chat notifications can route
/// Waiting-for-Human escalations to authorized employees without cross-module DbContext leaks.
/// </summary>
public interface IDeveloperSupportAudienceReader
{
    Task<IReadOnlyList<AudienceRecipient>> GetDeveloperChatStaffAsync(
        Guid developerTenantId,
        CancellationToken ct = default);

    Task<string?> GetUserFullNameAsync(
        Guid userId,
        CancellationToken ct = default);
}

public static class ChatOutboxEventTypes
{
    public const string ChatNotificationDispatch = "chat.notification.dispatch";
}

public sealed record ChatNotificationOutboxPayload(
    Guid EventId,
    DateTime OccurredAtUtc,
    Guid ConversationId,
    Guid DeveloperTenantId,
    Guid BrokerageTenantId,
    Guid? TargetUserId,
    bool NotifyDeveloperSupportTeam,
    bool IsHumanReply,
    bool IsHighPriority,
    string TitleEn,
    string TitleAr,
    string BodyEn,
    string BodyAr,
    string DeepLink);

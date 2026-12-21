using Microsoft.EntityFrameworkCore;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.Chat.Application;

/// <summary>
/// Read-only live Chat &amp; Human Takeover report provider (FR-28).
/// </summary>
public sealed class ChatReportReader(ChatDbContext db) : IChatReportReader
{
    public async Task<DeveloperChatReportData> GetDeveloperChatReportAsync(
        Guid developerTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        CancellationToken ct = default)
    {
        var conversations = await db.Conversations.AsNoTracking()
            .Where(c => c.DeveloperTenantId == developerTenantId
                && c.CreatedAtUtc >= fromUtc
                && c.CreatedAtUtc <= toUtc)
            .Select(c => new { c.Id, c.State, HasTakeover = c.TakeoverStartedAtUtc != null })
            .ToListAsync(ct);

        var takeoverCount = await db.ConversationTakeoverLogs.AsNoTracking()
            .CountAsync(t => t.DeveloperTenantId == developerTenantId
                && t.StartedAtUtc >= fromUtc
                && t.StartedAtUtc <= toUtc, ct);

        var messageCounts = await db.ChatMessages.AsNoTracking()
            .Where(m => m.DeveloperTenantId == developerTenantId
                && m.CreatedAtUtc >= fromUtc
                && m.CreatedAtUtc <= toUtc)
            .GroupBy(m => m.SenderType)
            .Select(g => new { Sender = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        int MsgOf(ChatSenderType sender) => messageCounts.FirstOrDefault(x => x.Sender == sender)?.Count ?? 0;

        var totalConvs = conversations.Count;
        var withTakeover = conversations.Count(c => c.HasTakeover || c.State == ConversationState.HumanActive);
        var rate = totalConvs > 0 ? decimal.Round((decimal)withTakeover * 100m / totalConvs, 1) : 0m;

        return new DeveloperChatReportData(
            ConversationsInPeriod: totalConvs,
            AiActiveCount: conversations.Count(c => c.State == ConversationState.AiActive),
            WaitingForHumanCount: conversations.Count(c => c.State == ConversationState.WaitingForHuman),
            HumanActiveCount: conversations.Count(c => c.State == ConversationState.HumanActive),
            ClosedOrArchivedCount: conversations.Count(c => c.State is ConversationState.Closed or ConversationState.Archived),
            TotalTakeoverEventsInPeriod: takeoverCount,
            AiMessagesInPeriod: MsgOf(ChatSenderType.AiAssistant),
            HumanDeveloperMessagesInPeriod: MsgOf(ChatSenderType.DeveloperHuman),
            BrokerMessagesInPeriod: MsgOf(ChatSenderType.Broker),
            HumanTakeoverRatePercent: rate);
    }

    public async Task<BrokerageChatReportData> GetBrokerageChatReportAsync(
        Guid brokerageTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        IReadOnlyCollection<Guid>? scopedBrokerUserIds,
        CancellationToken ct = default)
    {
        var convQuery = db.Conversations.AsNoTracking()
            .Where(c => c.BrokerageTenantId == brokerageTenantId
                && c.CreatedAtUtc >= fromUtc
                && c.CreatedAtUtc <= toUtc);

        if (scopedBrokerUserIds is not null)
        {
            convQuery = convQuery.Where(c => scopedBrokerUserIds.Contains(c.BrokerUserId));
        }

        var conversations = await convQuery
            .Select(c => new { c.Id, c.State, HasTakeover = c.TakeoverStartedAtUtc != null })
            .ToListAsync(ct);

        var convIds = conversations.Select(c => c.Id).ToArray();
        var msgCounts = convIds.Length == 0
            ? []
            : await db.ChatMessages.AsNoTracking()
                .Where(m => convIds.Contains(m.ConversationId)
                    && m.CreatedAtUtc >= fromUtc
                    && m.CreatedAtUtc <= toUtc)
                .GroupBy(m => m.SenderType)
                .Select(g => new { Sender = g.Key, Count = g.Count() })
                .ToListAsync(ct);

        int MsgOf(ChatSenderType sender) => msgCounts.FirstOrDefault(x => x.Sender == sender)?.Count ?? 0;

        return new BrokerageChatReportData(
            ConversationsInPeriod: conversations.Count,
            HumanAssistedCount: conversations.Count(c => c.HasTakeover || c.State == ConversationState.HumanActive),
            BrokerMessagesInPeriod: MsgOf(ChatSenderType.Broker),
            AiRepliesReceivedInPeriod: MsgOf(ChatSenderType.AiAssistant),
            HumanRepliesReceivedInPeriod: MsgOf(ChatSenderType.DeveloperHuman));
    }
}

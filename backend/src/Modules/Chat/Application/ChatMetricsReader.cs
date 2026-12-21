using Microsoft.EntityFrameworkCore;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Chat.Application;

public sealed class ChatMetricsReader(
    ChatDbContext db,
    IDateTimeProvider clock) : IChatMetricsReader
{
    public Task<int> GetBrokerConversationCountAsync(
        Guid brokerageTenantId,
        Guid brokerUserId,
        CancellationToken ct = default)
        => db.Conversations.AsNoTracking()
            .CountAsync(c => c.BrokerageTenantId == brokerageTenantId
                && c.BrokerUserId == brokerUserId
                && c.State != ConversationState.Archived, ct);

    public async Task<DeveloperChatKpiSummary> GetDeveloperChatKpisAsync(
        Guid developerTenantId,
        CancellationToken ct = default)
    {
        var since24h = clock.UtcNow.AddHours(-24);
        var stateCounts = await db.Conversations.AsNoTracking()
            .Where(c => c.DeveloperTenantId == developerTenantId)
            .GroupBy(c => c.State)
            .Select(g => new { State = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        var newLast24h = await db.Conversations.AsNoTracking()
            .CountAsync(c => c.DeveloperTenantId == developerTenantId && c.CreatedAtUtc >= since24h, ct);

        int Of(ConversationState state) => stateCounts.FirstOrDefault(x => x.State == state)?.Count ?? 0;

        return new DeveloperChatKpiSummary(
            TotalConversations: stateCounts.Sum(x => x.Count),
            NewLast24Hours: newLast24h,
            AiActiveCount: Of(ConversationState.AiActive),
            WaitingForHumanCount: Of(ConversationState.WaitingForHuman),
            HumanActiveCount: Of(ConversationState.HumanActive),
            ClosedCount: Of(ConversationState.Closed),
            ArchivedCount: Of(ConversationState.Archived));
    }
}

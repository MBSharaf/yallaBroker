using System.Collections.Concurrent;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;

namespace Platform.Modules.Chat.Realtime;

/// <summary>
/// Tells the people who watch the chats of a company that the list changed: the first change at once, and the changes
/// that follow together, once per <see cref="Gap"/>. Every one of them reloads the list, so one event per message
/// would make a busy company load it hundreds of times a minute.
/// </summary>
public sealed class ChatListUpdates(IHubContext<ChatHub> hubContext, TimeProvider time, ILogger<ChatListUpdates> logger)
{
    public static readonly TimeSpan Gap = TimeSpan.FromSeconds(3);

    /// <summary>The companies told within the last gap, with the chat that changed since then, if any.</summary>
    private readonly ConcurrentDictionary<Guid, Guid?> _recent = new();

    public void Announce(Guid tenantId, Guid conversationId)
    {
        while (true)
        {
            if (_recent.TryAdd(tenantId, null))
            {
                _ = TellAsync(tenantId, conversationId);
                return;
            }

            if (_recent.TryGetValue(tenantId, out var waiting) && _recent.TryUpdate(tenantId, conversationId, waiting))
            {
                return;
            }
        }
    }

    private async Task TellAsync(Guid tenantId, Guid conversationId)
    {
        Guid? changed = conversationId;
        while (true)
        {
            if (changed is { } id)
            {
                try
                {
                    await hubContext.Clients.Group(ChatHub.WatchersGroup(tenantId)).SendAsync(ChatHub.EventConversationUpdated, id);
                }
                catch (Exception ex)
                {
                    logger.LogWarning(ex, "Chat list update for company {TenantId} failed", tenantId);
                }
            }

            await Task.Delay(Gap, time);
            // Only an entry without a waiting change may leave, or that change would be lost.
            if (_recent.TryRemove(new KeyValuePair<Guid, Guid?>(tenantId, null)))
            {
                return;
            }

            changed = _recent[tenantId];
            _recent.TryUpdate(tenantId, null, changed);
        }
    }
}

using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Chat.Application;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Chat.Realtime;

public sealed record ChatTypingEvent(
    Guid ConversationId,
    ChatSenderType SenderType,
    string DisplayName,
    bool IsTyping,
    DateTime OccurredAtUtc);

public sealed record ChatStateChangedEvent(
    Guid ConversationId,
    ConversationState State,
    Guid? ActiveHumanEmployeeId,
    string? ActiveHumanDisplayName,
    DateTime? TakeoverStartedAtUtc,
    DateTime? TakeoverEndedAtUtc,
    string? EscalationReason,
    DateTime OccurredAtUtc);

public sealed record ChatMessagesReadEvent(
    Guid ConversationId,
    CompanyType ReaderCompanyType,
    DateTime ReadAtUtc);

/// <summary>
/// Authenticated SignalR Hub for real-time Chat messages, typing indicators, read receipts, and Human Takeover state changes.
/// Enforces bilateral tenant verification before admitting any connection to a conversation group.
/// </summary>
[Authorize]
public sealed class ChatHub(ChatDbContext db, TenantContext tenantContext) : Hub
{
    public const string Route = "/hubs/chat";
    public const string EventMessageReceived = "MessageReceived";
    public const string EventTypingChanged = "TypingChanged";
    public const string EventConversationStateChanged = "ConversationStateChanged";
    public const string EventMessagesRead = "MessagesRead";
    public const string EventConversationUpdated = "ConversationUpdated";

    public static string ConversationGroup(Guid conversationId) => $"conv:{conversationId:D}";
    public static string TenantGroup(Guid tenantId) => $"tenant:{tenantId:D}";

    public override async Task OnConnectedAsync()
    {
        if (!TryGetCaller(Context.User, out var userId, out var tenantId, out _))
        {
            Context.Abort();
            return;
        }

        if (tenantId.HasValue)
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, TenantGroup(tenantId.Value));
        }

        await base.OnConnectedAsync();
    }

    public async Task JoinConversation(Guid conversationId)
    {
        if (!TryGetCaller(Context.User, out var userId, out var tenantId, out var companyType) || !tenantId.HasValue)
        {
            throw new HubException("Unauthorized chat connection.");
        }

        tenantContext.SetAuthenticatedContext(tenantId, companyType, false, userId, ActorType.CompanyEmployee);
        var allowed = await db.Conversations.AsNoTracking()
            .AnyAsync(c => c.Id == conversationId && (c.DeveloperTenantId == tenantId.Value || c.BrokerageTenantId == tenantId.Value), Context.ConnectionAborted);

        if (!allowed)
        {
            throw new HubException("Conversation not found or access denied.");
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, ConversationGroup(conversationId));
    }

    public Task LeaveConversation(Guid conversationId)
        => Groups.RemoveFromGroupAsync(Context.ConnectionId, ConversationGroup(conversationId));

    private static bool TryGetCaller(ClaimsPrincipal? principal, out Guid userId, out Guid? tenantId, out CompanyType companyType)
    {
        userId = Guid.Empty;
        tenantId = null;
        companyType = CompanyType.Platform;

        var rawUser = principal?.FindFirstValue("sub") ?? principal?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!Guid.TryParse(rawUser, out userId))
        {
            return false;
        }

        var rawTenant = principal?.FindFirstValue("tenant_id");
        if (Guid.TryParse(rawTenant, out var parsedTenant))
        {
            tenantId = parsedTenant;
        }

        var rawType = principal?.FindFirstValue("company_type");
        if (Enum.TryParse<CompanyType>(rawType, ignoreCase: true, out var parsedType))
        {
            companyType = parsedType;
        }
        else if (byte.TryParse(rawType, out var byteType))
        {
            companyType = (CompanyType)byteType;
        }

        return true;
    }
}

public interface IChatRealtimeBroadcaster
{
    Task BroadcastMessageAsync(Guid developerTenantId, Guid brokerageTenantId, ChatMessageDto message, CancellationToken ct = default);
    Task BroadcastTypingAsync(Guid conversationId, ChatTypingEvent typing, CancellationToken ct = default);
    Task BroadcastStateChangedAsync(Guid developerTenantId, Guid brokerageTenantId, ChatStateChangedEvent stateEvent, CancellationToken ct = default);
    Task BroadcastMessagesReadAsync(Guid conversationId, ChatMessagesReadEvent readEvent, CancellationToken ct = default);
}

public sealed class SignalRChatBroadcaster(IHubContext<ChatHub> hubContext) : IChatRealtimeBroadcaster
{
    public async Task BroadcastMessageAsync(Guid developerTenantId, Guid brokerageTenantId, ChatMessageDto message, CancellationToken ct = default)
    {
        await hubContext.Clients.Group(ChatHub.ConversationGroup(message.ConversationId))
            .SendAsync(ChatHub.EventMessageReceived, message, ct);
        await hubContext.Clients.Groups(ChatHub.TenantGroup(developerTenantId), ChatHub.TenantGroup(brokerageTenantId))
            .SendAsync(ChatHub.EventConversationUpdated, message.ConversationId, ct);
    }

    public Task BroadcastTypingAsync(Guid conversationId, ChatTypingEvent typing, CancellationToken ct = default)
        => hubContext.Clients.Group(ChatHub.ConversationGroup(conversationId))
            .SendAsync(ChatHub.EventTypingChanged, typing, ct);

    public async Task BroadcastStateChangedAsync(Guid developerTenantId, Guid brokerageTenantId, ChatStateChangedEvent stateEvent, CancellationToken ct = default)
    {
        await hubContext.Clients.Group(ChatHub.ConversationGroup(stateEvent.ConversationId))
            .SendAsync(ChatHub.EventConversationStateChanged, stateEvent, ct);
        await hubContext.Clients.Groups(ChatHub.TenantGroup(developerTenantId), ChatHub.TenantGroup(brokerageTenantId))
            .SendAsync(ChatHub.EventConversationUpdated, stateEvent.ConversationId, ct);
    }

    public Task BroadcastMessagesReadAsync(Guid conversationId, ChatMessagesReadEvent readEvent, CancellationToken ct = default)
        => hubContext.Clients.Group(ChatHub.ConversationGroup(conversationId))
            .SendAsync(ChatHub.EventMessagesRead, readEvent, ct);
}

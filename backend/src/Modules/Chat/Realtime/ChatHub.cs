using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Platform.Modules.Chat.Application;
using Platform.Modules.Chat.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;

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
public sealed class ChatHub(
    IChatConversationService conversations,
    IPermissionEvaluator permissionEvaluator,
    TenantContext tenantContext) : Hub
{
    public const string Route = "/hubs/chat";
    public const string EventMessageReceived = "MessageReceived";
    public const string EventTypingChanged = "TypingChanged";
    public const string EventConversationStateChanged = "ConversationStateChanged";
    public const string EventMessagesRead = "MessagesRead";
    public const string EventConversationUpdated = "ConversationUpdated";

    public static string ConversationGroup(Guid conversationId) => $"conv:{conversationId:D}";
    /// <summary>The connections of one person, for changes in that person's own chats.</summary>
    public static string PersonGroup(Guid userId) => $"person:{userId:D}";
    /// <summary>The people of a company whose chat list holds the chats of others too.</summary>
    public static string WatchersGroup(Guid tenantId) => $"watchers:{tenantId:D}";

    public override async Task OnConnectedAsync()
    {
        if (!TryGetCaller(Context.User, out var userId, out var tenantId, out var companyType))
        {
            Context.Abort();
            return;
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, PersonGroup(userId));
        if (tenantId.HasValue && await SeesChatsOfOthersAsync(userId, tenantId.Value, companyType))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, WatchersGroup(tenantId.Value));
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
        // The same rule as reading the chat through the API: company, permission and data scope.
        var conversation = await conversations.GetConversationDetailAsync(conversationId, Context.ConnectionAborted);
        if (conversation.IsFailure)
        {
            throw new HubException("Conversation not found or access denied.");
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, ConversationGroup(conversationId));
    }

    public Task LeaveConversation(Guid conversationId)
        => Groups.RemoveFromGroupAsync(Context.ConnectionId, ConversationGroup(conversationId));

    /// <summary>A developer's whole team sees the chats the AI answers. In a brokerage only leaders and managers see more than their own.</summary>
    private async Task<bool> SeesChatsOfOthersAsync(Guid userId, Guid tenantId, CompanyType companyType)
    {
        tenantContext.SetAuthenticatedContext(tenantId, companyType, false, userId, ActorType.CompanyEmployee);
        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(
            userId, tenantId, ActorType.CompanyEmployee, companyType, Context.ConnectionAborted);
        return companyType switch
        {
            CompanyType.Developer => effective?.Permissions.Contains(PlatformPermissions.Chat.View) == true,
            CompanyType.Brokerage => effective is not null && effective.DataScope != DataScope.Own && effective.Permissions.Contains(PlatformPermissions.BrokerChat.View),
            _ => false
        };
    }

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
    Task BroadcastMessageAsync(Conversation conversation, ChatMessageDto message, CancellationToken ct = default);
    Task BroadcastTypingAsync(Guid conversationId, ChatTypingEvent typing, CancellationToken ct = default);
    Task BroadcastStateChangedAsync(Conversation conversation, ChatStateChangedEvent stateEvent, CancellationToken ct = default);
    Task BroadcastMessagesReadAsync(Guid conversationId, ChatMessagesReadEvent readEvent, CancellationToken ct = default);
}

public sealed class SignalRChatBroadcaster(IHubContext<ChatHub> hubContext, ChatListUpdates listUpdates) : IChatRealtimeBroadcaster
{
    public async Task BroadcastMessageAsync(Conversation conversation, ChatMessageDto message, CancellationToken ct = default)
    {
        await hubContext.Clients.Group(ChatHub.ConversationGroup(message.ConversationId))
            .SendAsync(ChatHub.EventMessageReceived, message, ct);
        await AnnounceListChangeAsync(conversation, ct);
    }

    public Task BroadcastTypingAsync(Guid conversationId, ChatTypingEvent typing, CancellationToken ct = default)
        => hubContext.Clients.Group(ChatHub.ConversationGroup(conversationId))
            .SendAsync(ChatHub.EventTypingChanged, typing, ct);

    public async Task BroadcastStateChangedAsync(Conversation conversation, ChatStateChangedEvent stateEvent, CancellationToken ct = default)
    {
        await hubContext.Clients.Group(ChatHub.ConversationGroup(stateEvent.ConversationId))
            .SendAsync(ChatHub.EventConversationStateChanged, stateEvent, ct);
        await AnnounceListChangeAsync(conversation, ct);
    }

    public Task BroadcastMessagesReadAsync(Guid conversationId, ChatMessagesReadEvent readEvent, CancellationToken ct = default)
        => hubContext.Clients.Group(ChatHub.ConversationGroup(conversationId))
            .SendAsync(ChatHub.EventMessagesRead, readEvent, ct);

    /// <summary>The two people of the chat hear it at once. Everyone else who lists it hears it with the other changes of the company.</summary>
    private async Task AnnounceListChangeAsync(Conversation conversation, CancellationToken ct)
    {
        string[] people = conversation.ActiveHumanEmployeeId is { } employee
            ? [ChatHub.PersonGroup(conversation.BrokerUserId), ChatHub.PersonGroup(employee)]
            : [ChatHub.PersonGroup(conversation.BrokerUserId)];
        await hubContext.Clients.Groups(people).SendAsync(ChatHub.EventConversationUpdated, conversation.Id, ct);

        listUpdates.Announce(conversation.DeveloperTenantId, conversation.Id);
        listUpdates.Announce(conversation.BrokerageTenantId, conversation.Id);
    }
}

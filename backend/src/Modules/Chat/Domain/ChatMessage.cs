using Platform.Shared.Entities;

namespace Platform.Modules.Chat.Domain;

public sealed class ChatMessage : BaseEntity, IBilateralTenantOwned
{
    public Guid ConversationId { get; private set; }
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public ChatSenderType SenderType { get; private set; }
    public Guid? SenderUserId { get; private set; }
    public string SenderDisplayName { get; private set; } = string.Empty;
    public ChatMessageType MessageType { get; private set; } = ChatMessageType.Text;
    public string? TextContent { get; private set; }
    public ChatMessageDeliveryStatus DeliveryStatus { get; private set; } = ChatMessageDeliveryStatus.Sent;
    public string? ClientMessageId { get; private set; }
    public Guid? InReplyToMessageId { get; private set; }
    public string? ReferencedUnitIdsJson { get; private set; }
    public string? MetadataJson { get; private set; }
    public DateTime? ReadByBrokerAtUtc { get; private set; }
    public DateTime? ReadByDeveloperAtUtc { get; private set; }

    public Conversation? Conversation { get; private set; }
    public List<ChatMessageAttachment> Attachments { get; } = [];

    private ChatMessage() { }

    public static ChatMessage Create(
        Guid conversationId,
        Guid developerTenantId,
        Guid brokerageTenantId,
        ChatSenderType senderType,
        Guid? senderUserId,
        string senderDisplayName,
        ChatMessageType messageType,
        string? textContent,
        DateTime utcNow,
        string? clientMessageId = null,
        Guid? inReplyToMessageId = null,
        string? referencedUnitIdsJson = null,
        string? metadataJson = null)
    {
        return new ChatMessage
        {
            ConversationId = conversationId,
            DeveloperTenantId = developerTenantId,
            BrokerageTenantId = brokerageTenantId,
            SenderType = senderType,
            SenderUserId = senderUserId,
            SenderDisplayName = senderDisplayName.Trim()[..Math.Min(senderDisplayName.Trim().Length, 160)],
            MessageType = messageType,
            TextContent = string.IsNullOrWhiteSpace(textContent) ? null : textContent.Trim(),
            DeliveryStatus = ChatMessageDeliveryStatus.Delivered,
            ClientMessageId = string.IsNullOrWhiteSpace(clientMessageId) ? null : clientMessageId.Trim(),
            InReplyToMessageId = inReplyToMessageId,
            ReferencedUnitIdsJson = referencedUnitIdsJson,
            MetadataJson = metadataJson,
            CreatedAtUtc = utcNow
        };
    }

    public void MarkReadByBroker(DateTime utcNow)
    {
        ReadByBrokerAtUtc ??= utcNow;
        DeliveryStatus = ChatMessageDeliveryStatus.Read;
    }

    public void MarkReadByDeveloper(DateTime utcNow)
    {
        ReadByDeveloperAtUtc ??= utcNow;
        DeliveryStatus = ChatMessageDeliveryStatus.Read;
    }
}

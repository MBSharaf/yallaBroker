using Platform.Shared.Entities;

namespace Platform.Modules.Chat.Domain;

public sealed class ChatMessageAttachment : BaseEntity, IBilateralTenantOwned
{
    public Guid ConversationId { get; private set; }
    public Guid? MessageId { get; private set; }
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public Guid UploadedByUserId { get; private set; }
    public string StorageKey { get; private set; } = string.Empty;
    public string FileName { get; private set; } = string.Empty;
    public string ContentType { get; private set; } = string.Empty;
    public long SizeBytes { get; private set; }
    public int? DurationSeconds { get; private set; }
    public ChatMessageType AttachmentKind { get; private set; }
    public bool IsVerified { get; private set; }

    public ChatMessage? Message { get; private set; }

    private ChatMessageAttachment() { }

    public static ChatMessageAttachment CreatePending(
        Guid conversationId,
        Guid developerTenantId,
        Guid brokerageTenantId,
        Guid uploadedByUserId,
        string storageKey,
        string fileName,
        string contentType,
        long declaredSizeBytes,
        int? durationSeconds,
        ChatMessageType attachmentKind,
        DateTime utcNow)
    {
        return new ChatMessageAttachment
        {
            ConversationId = conversationId,
            DeveloperTenantId = developerTenantId,
            BrokerageTenantId = brokerageTenantId,
            UploadedByUserId = uploadedByUserId,
            StorageKey = storageKey,
            FileName = fileName.Trim()[..Math.Min(fileName.Trim().Length, 240)],
            ContentType = contentType.Trim().ToLowerInvariant(),
            SizeBytes = declaredSizeBytes,
            DurationSeconds = durationSeconds,
            AttachmentKind = attachmentKind,
            IsVerified = false,
            CreatedAtUtc = utcNow
        };
    }

    public void MarkVerified(long actualSizeBytes, DateTime utcNow)
    {
        SizeBytes = actualSizeBytes;
        IsVerified = true;
        UpdatedAtUtc = utcNow;
    }

    public void AttachToMessage(Guid messageId, DateTime utcNow)
    {
        MessageId = messageId;
        UpdatedAtUtc = utcNow;
    }
}

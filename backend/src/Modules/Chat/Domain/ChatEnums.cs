namespace Platform.Modules.Chat.Domain;

/// <summary>Conversation lifecycle state machine (PART 10.7 + DOC-10).</summary>
public enum ConversationState : byte
{
    AiActive = 1,
    WaitingForHuman = 2,
    HumanActive = 3,
    Closed = 4,
    Archived = 5
}

/// <summary>Transparent sender identity so AI is never disguised as a human employee (PART 10.8).</summary>
public enum ChatSenderType : byte
{
    Broker = 1,
    AiAssistant = 2,
    DeveloperHuman = 3,
    System = 4
}

/// <summary>Extensible message types supporting text, images, audio/voice notes, documents, and video.</summary>
public enum ChatMessageType : byte
{
    Text = 1,
    Image = 2,
    Audio = 3,
    VoiceNote = 4,
    Document = 5,
    Video = 6,
    SystemNotice = 7
}

public enum ChatMessageDeliveryStatus : byte
{
    Sent = 1,
    Delivered = 2,
    Read = 3,
    Suppressed = 4
}

public enum WebhookDirection : byte
{
    Outbound = 1,
    Inbound = 2
}

public enum WebhookDeliveryStatus : byte
{
    Pending = 1,
    Succeeded = 2,
    Retrying = 3,
    FailedPermanent = 4,
    DeadLetter = 5
}

using System.Text.Json;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

/// <summary>
/// Reuses the unified Phase 10 NotificationDispatchEngine (In-App + SignalR + Mobile Push + Deep Links)
/// for all Phase 12 Chat events (NewChatMessage, HumanReply, and Waiting-for-Human escalations).
/// </summary>
public sealed class ChatNotificationOutboxHandler(
    INotificationDispatchEngine dispatchEngine,
    IDeveloperSupportAudienceReader staffReader) : IOutboxEventHandler
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public string EventType => ChatOutboxEventTypes.ChatNotificationDispatch;

    private sealed record Envelope(ChatNotificationOutboxPayload? Payload);

    public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var envelope = JsonSerializer.Deserialize<Envelope>(payloadJson, JsonOptions);
        var payload = envelope?.Payload ?? JsonSerializer.Deserialize<ChatNotificationOutboxPayload>(payloadJson, JsonOptions);
        if (payload is null) return;

        IReadOnlyList<AudienceRecipient> recipients;
        if (payload.NotifyDeveloperSupportTeam)
        {
            recipients = await staffReader.GetDeveloperChatStaffAsync(payload.DeveloperTenantId, cancellationToken);
        }
        else if (payload.TargetUserId.HasValue)
        {
            var tenantId = payload.IsHumanReply || !payload.NotifyDeveloperSupportTeam
                ? payload.BrokerageTenantId
                : payload.DeveloperTenantId;
            // When notifying a developer employee directly (ActiveHumanEmployeeId), target tenant is DeveloperTenantId
            if (!payload.IsHumanReply && payload.TitleEn.StartsWith("New broker message", StringComparison.Ordinal))
            {
                tenantId = payload.DeveloperTenantId;
            }

            recipients = [new AudienceRecipient(payload.TargetUserId.Value, tenantId, IsPlatformVip: false)];
        }
        else
        {
            return;
        }

        if (recipients.Count == 0) return;

        var draft = new NotificationDraft(
            Type: payload.IsHumanReply ? NotificationType.HumanReply : NotificationType.NewChatMessage,
            Priority: payload.IsHighPriority ? NotificationPriority.High : NotificationPriority.Normal,
            TitleEn: payload.TitleEn,
            TitleAr: payload.TitleAr,
            BodyEn: payload.BodyEn,
            BodyAr: payload.BodyAr,
            DeepLink: payload.DeepLink,
            EntityType: "Conversation",
            EntityId: payload.ConversationId,
            SourceDeveloperTenantId: payload.DeveloperTenantId,
            DeduplicationPrefix: $"chat:{payload.EventId:N}");

        await dispatchEngine.DispatchAsync(draft, recipients, cancellationToken);
    }
}

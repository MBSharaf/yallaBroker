using System.Text.Json;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

public sealed class SupportReplyNotificationHandler(INotificationDispatchEngine dispatchEngine) : IOutboxEventHandler
{
    public string EventType => SupportReplyDomainEvent.Type;

    public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var reply = JsonSerializer.Deserialize<SupportReplyDomainEvent>(payloadJson, JsonSerializerOptions.Web)!;
        var draft = new NotificationDraft(
            NotificationType.SupportReply,
            NotificationPriority.High,
            TitleEn: "The support team answered you",
            TitleAr: "فريق الدعم رد عليك",
            BodyEn: reply.Subject,
            BodyAr: reply.Subject,
            DeepLink: $"/portal/support/{reply.TicketId}",
            EntityType: "SupportTicket",
            EntityId: reply.TicketId,
            SourceDeveloperTenantId: null,
            DeduplicationPrefix: $"support:{reply.EventId:N}");
        await dispatchEngine.DispatchAsync(draft, [new AudienceRecipient(reply.RecipientUserId, reply.TenantId, IsPlatformVip: false)], cancellationToken);
    }
}

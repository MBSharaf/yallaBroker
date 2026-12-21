using System.Text.Json;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

/// <summary>
/// Reuses the unified Phase 10 NotificationDispatchEngine (In-App + SignalR + Mobile Push + Deep Links)
/// for Phase 14 Commission lifecycle updates (Approved, PartiallyPaid, Paid) disclosed by the Developer.
/// </summary>
public sealed class CommissionNotificationOutboxHandler(
    INotificationDispatchEngine dispatchEngine) : IOutboxEventHandler
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public string EventType => CommissionOutboxEventTypes.CommissionNotificationDispatch;

    private sealed record Envelope(CommissionNotificationOutboxPayload? Payload);

    public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var envelope = JsonSerializer.Deserialize<Envelope>(payloadJson, JsonOptions);
        var payload = envelope?.Payload ?? JsonSerializer.Deserialize<CommissionNotificationOutboxPayload>(payloadJson, JsonOptions);
        if (payload is null) return;

        var recipients = new[]
        {
            new AudienceRecipient(payload.TargetUserId, payload.BrokerageTenantId, IsPlatformVip: false)
        };

        var draft = new NotificationDraft(
            Type: NotificationType.NewActivity,
            Priority: payload.IsHighPriority ? NotificationPriority.High : NotificationPriority.Normal,
            TitleEn: payload.TitleEn,
            TitleAr: payload.TitleAr,
            BodyEn: payload.BodyEn,
            BodyAr: payload.BodyAr,
            DeepLink: payload.DeepLink,
            EntityType: "CommissionRecord",
            EntityId: payload.CommissionRecordId,
            SourceDeveloperTenantId: payload.DeveloperTenantId,
            DeduplicationPrefix: $"com:{payload.EventId:N}");

        await dispatchEngine.DispatchAsync(draft, recipients, cancellationToken);
    }
}

using System.Text.Json;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

/// <summary>
/// Reuses the unified Phase 10 NotificationDispatchEngine (In-App + SignalR + Mobile Push + Deep Links)
/// for all Phase 13 CRM events (LeadAccepted, LeadRejected, LeadUpdated, DealStatusChanged, NewActivity).
/// </summary>
public sealed class CrmNotificationOutboxHandler(
    INotificationDispatchEngine dispatchEngine,
    ICrmAudienceReader crmAudience) : IOutboxEventHandler
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public string EventType => CrmOutboxEventTypes.CrmNotificationDispatch;

    private sealed record Envelope(CrmNotificationOutboxPayload? Payload);

    public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var envelope = JsonSerializer.Deserialize<Envelope>(payloadJson, JsonOptions);
        var payload = envelope?.Payload ?? JsonSerializer.Deserialize<CrmNotificationOutboxPayload>(payloadJson, JsonOptions);
        if (payload is null) return;

        IReadOnlyList<AudienceRecipient> recipients;
        if (payload.NotifyDeveloperLeadTeam)
        {
            recipients = await crmAudience.GetDeveloperLeadStaffAsync(payload.DeveloperTenantId, cancellationToken);
        }
        else if (payload.TargetUserId.HasValue)
        {
            recipients =
            [
                new AudienceRecipient(
                    payload.TargetUserId.Value,
                    payload.TargetTenantId ?? payload.BrokerageTenantId,
                    IsPlatformVip: false)
            ];
        }
        else
        {
            return;
        }

        if (recipients.Count == 0) return;

        var draft = new NotificationDraft(
            Type: (NotificationType)(byte)payload.Kind,
            Priority: payload.IsHighPriority ? NotificationPriority.High : NotificationPriority.Normal,
            TitleEn: payload.TitleEn,
            TitleAr: payload.TitleAr,
            BodyEn: payload.BodyEn,
            BodyAr: payload.BodyAr,
            DeepLink: payload.DeepLink,
            EntityType: payload.EntityType,
            EntityId: payload.EntityId,
            SourceDeveloperTenantId: payload.DeveloperTenantId,
            DeduplicationPrefix: $"crm:{payload.EventId:N}");

        await dispatchEngine.DispatchAsync(draft, recipients, cancellationToken);
    }
}

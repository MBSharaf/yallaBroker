using System.Text.Json;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

public sealed class PlatformTeamAlertHandler(
    IPlatformAdminStaffBridge staff,
    IPlatformAdminRolePermissionResolver roles,
    INotificationDispatchEngine dispatchEngine) : IOutboxEventHandler
{
    private const int MaxAdmins = 100;

    public string EventType => PlatformTeamAlertDomainEvent.Type;

    public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var alert = JsonSerializer.Deserialize<PlatformTeamAlertDomainEvent>(payloadJson, JsonSerializerOptions.Web)!;
        var admins = await staff.ListPlatformAdminsAsync(null, 1, MaxAdmins, cancellationToken);
        var recipients = new List<AudienceRecipient>();
        foreach (var role in admins.Items.Where(admin => admin.IsActive).GroupBy(admin => admin.PlatformRole))
        {
            var permissions = await roles.ResolvePermissionsAsync(role.Key, cancellationToken);
            if (permissions?.Contains(alert.Permission) == true)
            {
                recipients.AddRange(role.Select(admin => new AudienceRecipient(admin.Id, TenantId: null, IsPlatformVip: false)));
            }
        }

        await dispatchEngine.DispatchAsync(
            new NotificationDraft(
                NotificationType.NewActivity,
                NotificationPriority.High,
                alert.TitleEn,
                alert.TitleAr,
                BodyEn: alert.Body,
                BodyAr: alert.Body,
                alert.DeepLink,
                alert.EntityType,
                alert.EntityId,
                SourceDeveloperTenantId: null,
                DeduplicationPrefix: $"team-alert:{alert.EventId:N}"),
            recipients,
            cancellationToken);
    }
}

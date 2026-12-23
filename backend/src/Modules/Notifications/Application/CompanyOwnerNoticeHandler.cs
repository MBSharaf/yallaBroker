using System.Text.Json;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

public sealed class CompanyOwnerNoticeHandler(INotificationAudienceDirectory audience, INotificationDispatchEngine dispatchEngine) : IOutboxEventHandler
{
    public string EventType => CompanyOwnerNoticeDomainEvent.Type;

    public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var notice = JsonSerializer.Deserialize<CompanyOwnerNoticeDomainEvent>(payloadJson, JsonSerializerOptions.Web)!;
        await dispatchEngine.DispatchAsync(
            new NotificationDraft(
                NotificationType.NewActivity, NotificationPriority.High, notice.TitleEn, notice.TitleAr, notice.BodyEn, notice.BodyAr,
                notice.DeepLink, "Company", notice.CompanyId, SourceDeveloperTenantId: null, DeduplicationPrefix: $"company-notice:{notice.EventId:N}"),
            notice.UserId is { } userId
                ? [new AudienceRecipient(userId, notice.CompanyId, IsPlatformVip: false)]
                : await audience.GetCompanyOwnerUsersAsync(notice.CompanyId, cancellationToken),
            cancellationToken);
    }
}

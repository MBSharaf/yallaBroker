using Platform.Modules.Notifications.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

/// <summary>
/// Reuses THE SAME Phase 10 INotificationDispatchEngine to broadcast official Platform Announcements
/// to approved companies (All, Developers, or Brokerages). Zero separate notification pipelines!
/// </summary>
public sealed class AnnouncementBroadcastBridge(
    INotificationAudienceDirectory audienceDirectory,
    INotificationDispatchEngine dispatchEngine) : IAnnouncementBroadcastBridge
{
    public async Task<int> BroadcastPlatformAnnouncementAsync(
        Guid announcementId,
        string titleEn,
        string titleAr,
        string bodyEn,
        string bodyAr,
        byte audience,
        CancellationToken cancellationToken = default)
    {
        CompanyType? filter = audience switch
        {
            2 => CompanyType.Developer,
            3 => CompanyType.Brokerage,
            _ => null
        };

        var recipients = await audienceDirectory.GetAllApprovedCompanyUsersAsync(filter, cancellationToken);
        if (recipients.Count == 0)
        {
            return 0;
        }

        var deepLink = filter == CompanyType.Developer ? "/portal/developer" : "/portal/marketplace";
        var draft = new NotificationDraft(
            NotificationType.PlatformAnnouncement,
            NotificationPriority.Normal,
            TitleEn: titleEn,
            TitleAr: titleAr,
            BodyEn: bodyEn,
            BodyAr: bodyAr,
            DeepLink: deepLink,
            EntityType: "PlatformAnnouncement",
            EntityId: announcementId,
            SourceDeveloperTenantId: null,
            DeduplicationPrefix: $"announcement:{announcementId:N}");

        var result = await dispatchEngine.DispatchAsync(draft, recipients, cancellationToken);
        return result.PersistedCount;
    }
}

using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Notifications.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

/// <summary>A launch boost that took its slot of the day and now has to go out.</summary>
public sealed record LaunchBoostDomainEvent(Guid EventId, DateTime OccurredAtUtc, Guid? TargetCommunityId, NotificationDraft Draft) : IDomainEvent
{
    public const string Type = "notifications.launch_boost.send";

    public string EventType => Type;
}

/// <summary>Sends the boost to up to every broker of the platform, outside the request of the administrator.</summary>
public sealed class LaunchBoostHandler(LaunchBoostAudience audience, INotificationDispatchEngine dispatchEngine) : IOutboxEventHandler
{
    public string EventType => LaunchBoostDomainEvent.Type;

    public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var boost = JsonSerializer.Deserialize<LaunchBoostDomainEvent>(payloadJson, JsonSerializerOptions.Web)!;
        await dispatchEngine.DispatchAsync(boost.Draft, await audience.ResolveAsync(boost.TargetCommunityId, cancellationToken), cancellationToken);
    }
}

/// <summary>Everyone at the approved brokerages, or only those who follow a developer of the chosen community.</summary>
public sealed class LaunchBoostAudience(
    NotificationsDbContext db,
    IMarketplaceBoostReader marketplaceReader,
    INotificationAudienceDirectory audienceDirectory,
    TenantContext mutableTenantContext)
{
    public async Task<IReadOnlyList<AudienceRecipient>> ResolveAsync(Guid? targetCommunityId, CancellationToken ct)
    {
        if (!targetCommunityId.HasValue)
        {
            return await audienceDirectory.GetAllApprovedBrokerageUsersAsync(vipOnly: false, ct);
        }

        var developerIds = await marketplaceReader.GetDeveloperIdsInCommunityAsync(targetCommunityId.Value, ct);
        if (developerIds.Count == 0)
        {
            return [];
        }

        List<(Guid UserId, Guid TenantId)> followers;
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            followers = await db.DeveloperFollows.AsNoTracking().IgnoreQueryFilters()
                .Where(f => developerIds.Contains(f.DeveloperTenantId))
                .Select(f => new ValueTuple<Guid, Guid>(f.UserId, f.TenantId))
                .ToListAsync(ct);
        }

        if (followers.Count == 0)
        {
            return [];
        }

        var tenantIds = followers.Select(f => f.TenantId).Distinct().ToArray();
        var activeUsers = await audienceDirectory.GetActiveUsersByCompaniesAsync(tenantIds, ct);
        var followerUserIds = followers.Select(f => f.UserId).ToHashSet();
        return activeUsers.Where(u => followerUserIds.Contains(u.UserId)).ToList();
    }
}

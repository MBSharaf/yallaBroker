using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Modules.Notifications.Domain;
using Platform.Modules.Notifications.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Notifications.Application;

public interface INotificationFollowService
{
    Task<IReadOnlyList<FollowedDeveloperDto>> ListFollowedAsync(CancellationToken ct = default);
    Task<FollowStatusResponse> GetFollowStatusAsync(IReadOnlyCollection<Guid> developerIds, CancellationToken ct = default);
    Task<Result> FollowAsync(Guid developerId, CancellationToken ct = default);
    Task<Result> UnfollowAsync(Guid developerId, CancellationToken ct = default);
    /// <summary>How many companies and brokers follow the calling developer, and how many brokers an advert can reach. Never who.</summary>
    Task<DeveloperReachDto> GetMyReachAsync(CancellationToken ct = default);
}

public sealed class NotificationFollowService(
    NotificationsDbContext db,
    INotificationAudienceDirectory audienceDirectory,
    ICompanyDirectory companyDirectory,
    TenantContext tenantContext,
    IDateTimeProvider clock) : INotificationFollowService
{
    public async Task<IReadOnlyList<FollowedDeveloperDto>> ListFollowedAsync(CancellationToken ct = default)
    {
        var follows = await db.DeveloperFollows.AsNoTracking()
            .OrderByDescending(f => f.CreatedAtUtc)
            .Select(f => new { f.DeveloperTenantId, f.CreatedAtUtc })
            .ToListAsync(ct);

        if (follows.Count == 0)
        {
            return [];
        }

        var developers = await companyDirectory.ListApprovedDevelopersAsync(search: null, ct);
        var devMap = developers.ToDictionary(d => d.Id);

        var items = new List<FollowedDeveloperDto>(follows.Count);
        foreach (var f in follows)
        {
            if (devMap.TryGetValue(f.DeveloperTenantId, out var dev))
            {
                items.Add(new FollowedDeveloperDto(dev.Id, dev.Name, dev.CountryCode, f.CreatedAtUtc));
            }
        }

        return items;
    }

    public async Task<DeveloperReachDto> GetMyReachAsync(CancellationToken ct = default)
    {
        if (tenantContext is not { TenantId: { } developerId, CompanyType: CompanyType.Developer })
        {
            return new DeveloperReachDto(0, 0, 0);
        }

        var brokers = await audienceDirectory.GetAllApprovedBrokerageUsersAsync(vipOnly: false, ct);
        // Follows belong to the brokers who made them, so the count needs a bypass and returns numbers only.
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var followers = await db.DeveloperFollows.AsNoTracking()
            .Where(f => f.DeveloperTenantId == developerId)
            .GroupBy(_ => 1)
            .Select(g => new { Brokers = g.Count(), Companies = g.Select(f => f.TenantId).Distinct().Count() })
            .FirstOrDefaultAsync(ct);
        return new DeveloperReachDto(followers?.Companies ?? 0, followers?.Brokers ?? 0, brokers.Count);
    }

    public async Task<FollowStatusResponse> GetFollowStatusAsync(IReadOnlyCollection<Guid> developerIds, CancellationToken ct = default)
    {
        var query = db.DeveloperFollows.AsNoTracking();
        if (developerIds.Count > 0)
        {
            var distinct = developerIds.Distinct().ToArray();
            query = query.Where(f => distinct.Contains(f.DeveloperTenantId));
        }

        var followed = await query.Select(f => f.DeveloperTenantId).ToListAsync(ct);
        return new FollowStatusResponse(followed);
    }

    public async Task<Result> FollowAsync(Guid developerId, CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Brokerage || tenantContext.TenantId is null || tenantContext.UserId is null)
        {
            return Result.Failure(Error.Forbidden("BROKERAGE_ONLY", "Only approved brokerage employees can follow developers."));
        }

        if (!await audienceDirectory.IsApprovedDeveloperAsync(developerId, ct))
        {
            return Result.Failure(Error.NotFound("DEVELOPER_NOT_FOUND", "Approved developer not found."));
        }

        var exists = await db.DeveloperFollows.AsNoTracking()
            .AnyAsync(f => f.DeveloperTenantId == developerId, ct);
        if (exists)
        {
            return Result.Success();
        }

        var now = clock.UtcNow;
        var follow = DeveloperFollow.Create(tenantContext.TenantId.Value, tenantContext.UserId.Value, developerId, now);
        db.DeveloperFollows.Add(follow);
        db.AddAuditEntry(clock, new AuditEntry("DEVELOPER_FOLLOWED", nameof(DeveloperFollow), developerId.ToString()));
        var devName = await companyDirectory.GetNameAsync(developerId, ct) ?? "Developer";
        db.ActivityLogs.Add(ActivityLog.Create(
            tenantContext.TenantId.Value, tenantContext.UserId.Value, tenantContext.ActorType,
            "DEVELOPER_FOLLOWED", "Developer", developerId.ToString(), $"Followed developer {devName}.", now));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> UnfollowAsync(Guid developerId, CancellationToken ct = default)
    {
        var existing = await db.DeveloperFollows
            .FirstOrDefaultAsync(f => f.DeveloperTenantId == developerId, ct);
        if (existing is null)
        {
            return Result.Success();
        }

        db.DeveloperFollows.Remove(existing);
        db.AddAuditEntry(clock, new AuditEntry("DEVELOPER_UNFOLLOWED", nameof(DeveloperFollow), developerId.ToString()));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }
}

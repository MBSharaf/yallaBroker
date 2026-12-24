using Microsoft.EntityFrameworkCore;
using Platform.Modules.Notifications.Domain;
using Platform.Modules.Notifications.Persistence;
using Platform.Modules.Notifications.Realtime;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Notifications.Application;

public interface INotificationInboxService
{
    Task<NotificationPageResponse> ListAsync(bool unreadOnly, NotificationType? type, int page, int pageSize, CancellationToken ct = default);
    Task<UnreadCountResponse> GetUnreadCountAsync(CancellationToken ct = default);
    Task<Result> MarkReadAsync(Guid notificationId, CancellationToken ct = default);
    Task<int> MarkAllReadAsync(CancellationToken ct = default);
    Task<IReadOnlyList<NotificationPreferenceDto>> GetPreferencesAsync(CancellationToken ct = default);
    Task<Result<IReadOnlyList<NotificationPreferenceDto>>> UpdatePreferencesAsync(UpdateNotificationPreferencesRequest request, CancellationToken ct = default);
    Task<Result> RegisterDeviceAsync(RegisterPushDeviceRequest request, CancellationToken ct = default);
    Task<Result> UnregisterDeviceAsync(UnregisterPushDeviceRequest request, CancellationToken ct = default);
}

public sealed class NotificationInboxService(
    NotificationsDbContext db,
    ITenantContext tenantContext,
    TenantContext mutableTenantContext,
    IRealtimeNotificationPusher realtime,
    IDateTimeProvider clock) : INotificationInboxService, IPushDeviceRevoker
{
    private static readonly (NotificationType Type, string Category, string LabelEn, string LabelAr)[] PreferenceCatalog =
    [
        (NotificationType.VipEarlyAccess, "vip", "VIP Early Access Launches", "إطلاقات VIP المبكرة"),
        (NotificationType.PrivateVipInventory, "vip", "Private VIP Partner Units", "وحدات شركاء VIP الخاصين"),
        (NotificationType.SponsoredLaunchBoost, "marketplace", "Featured Launch Boosts", "إعلانات الإطلاقات المميزة"),
        (NotificationType.NewProjectPublished, "inventory", "New Projects", "المشروعات الجديدة"),
        (NotificationType.NewUnitPublished, "inventory", "New Units", "الوحدات الجديدة"),
        (NotificationType.UnitPriceUpdated, "inventory", "Unit Price Updates", "تحديثات أسعار الوحدات"),
        (NotificationType.UnitStatusChanged, "inventory", "Unit Availability Changes", "تغيّر حالة الوحدات"),
        (NotificationType.SpecialOfferPublished, "inventory", "Special Offers", "العروض الخاصة"),
        (NotificationType.NewDeveloperPost, "marketplace", "Developer Posts & News", "منشورات وأخبار المطورين"),
        (NotificationType.NewChatMessage, "chat", "New Chat Messages", "رسائل المحادثات الجديدة"),
        (NotificationType.HumanReply, "chat", "Human Agent Replies", "ردود الموظف البشري"),
        (NotificationType.LeadAccepted, "pipeline", "Lead Accepted", "قبول عميل"),
        (NotificationType.LeadRejected, "pipeline", "Lead Rejected", "رفض عميل"),
        (NotificationType.LeadUpdated, "pipeline", "Lead Updates", "تحديثات العملاء"),
        (NotificationType.DealStatusChanged, "pipeline", "Deal Status Changes", "تغيّر حالة الصفقات"),
        (NotificationType.NewInvitation, "account", "Team Invitations", "دعوات الفريق"),
        (NotificationType.CompanyApproval, "account", "Company Verification Updates", "تحديثات توثيق الشركة")
    ];

    public async Task<NotificationPageResponse> ListAsync(
        bool unreadOnly,
        NotificationType? type,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = db.Notifications.AsNoTracking();
        if (unreadOnly)
        {
            query = query.Where(n => !n.IsRead);
        }

        if (type.HasValue)
        {
            query = query.Where(n => n.Type == type.Value);
        }

        var total = await query.CountAsync(ct);
        var unreadCount = await db.Notifications.AsNoTracking().CountAsync(n => !n.IsRead, ct);

        var items = await query
            .OrderByDescending(n => n.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(n => new NotificationDto(
                n.Id, n.Type, n.Priority, n.TitleEn, n.TitleAr, n.BodyEn, n.BodyAr,
                n.DeepLink, n.EntityType, n.EntityId, n.SourceDeveloperTenantId,
                n.IsRead, n.ReadAtUtc, n.CreatedAtUtc))
            .ToListAsync(ct);

        return new NotificationPageResponse(items, page, pageSize, total, unreadCount);
    }

    public async Task<UnreadCountResponse> GetUnreadCountAsync(CancellationToken ct = default)
        => new(await db.Notifications.AsNoTracking().CountAsync(n => !n.IsRead, ct));

    public async Task<Result> MarkReadAsync(Guid notificationId, CancellationToken ct = default)
    {
        var item = await db.Notifications.FirstOrDefaultAsync(n => n.Id == notificationId, ct);
        if (item is null)
        {
            return Result.Failure(Error.NotFound("NOTIFICATION_NOT_FOUND", "Notification not found."));
        }

        if (item.MarkRead(clock.UtcNow))
        {
            await db.SaveChangesAsync(ct);
            if (tenantContext.UserId is { } userId)
            {
                var unread = await db.Notifications.AsNoTracking().CountAsync(n => !n.IsRead, ct);
                await realtime.PushUnreadCountAsync(userId, unread, ct);
            }
        }

        return Result.Success();
    }

    public async Task<int> MarkAllReadAsync(CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        var updated = await db.Notifications
            .Where(n => !n.IsRead)
            .ExecuteUpdateAsync(set => set
                .SetProperty(n => n.IsRead, true)
                .SetProperty(n => n.ReadAtUtc, now), ct);

        if (updated > 0 && tenantContext.UserId is { } userId)
        {
            await realtime.PushUnreadCountAsync(userId, 0, ct);
        }

        return updated;
    }

    public async Task<IReadOnlyList<NotificationPreferenceDto>> GetPreferencesAsync(CancellationToken ct = default)
    {
        var stored = await db.UserNotificationPreferences.AsNoTracking()
            .ToDictionaryAsync(p => p.NotificationType, ct);

        return PreferenceCatalog.Select(entry =>
        {
            var found = stored.TryGetValue(entry.Type, out var pref);
            return new NotificationPreferenceDto(
                entry.Type,
                entry.Category,
                entry.LabelEn,
                entry.LabelAr,
                found ? pref!.InAppEnabled : true,
                found ? pref!.PushEnabled : true,
                found ? pref!.EmailEnabled : false);
        }).ToList();
    }

    public async Task<Result<IReadOnlyList<NotificationPreferenceDto>>> UpdatePreferencesAsync(
        UpdateNotificationPreferencesRequest request,
        CancellationToken ct = default)
    {
        if (tenantContext.UserId is not { } userId)
        {
            return Error.Unauthorized("UNAUTHENTICATED", "Sign in first.");
        }

        var now = clock.UtcNow;
        var existing = await db.UserNotificationPreferences.ToDictionaryAsync(p => p.NotificationType, ct);

        foreach (var item in request.Preferences)
        {
            if (existing.TryGetValue(item.NotificationType, out var pref))
            {
                pref.Update(item.InAppEnabled, item.PushEnabled, item.EmailEnabled, now);
            }
            else
            {
                var created = UserNotificationPreference.Create(
                    tenantContext.TenantId, userId, item.NotificationType,
                    item.InAppEnabled, item.PushEnabled, item.EmailEnabled, now);
                db.UserNotificationPreferences.Add(created);
                existing[item.NotificationType] = created;
            }
        }

        await db.SaveChangesAsync(ct);
        return Result<IReadOnlyList<NotificationPreferenceDto>>.Success(await GetPreferencesAsync(ct));
    }

    public async Task<Result> RegisterDeviceAsync(RegisterPushDeviceRequest request, CancellationToken ct = default)
    {
        if (tenantContext.UserId is not { } userId)
        {
            return Result.Failure(Error.Unauthorized("UNAUTHENTICATED", "Sign in first."));
        }

        var tokenValue = request.Token.Trim();
        var now = clock.UtcNow;

        // A physical phone may have been signed into another account earlier; check globally by token
        // under temporary system bypass so the previous user NEVER receives pushes meant for the new user.
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var existing = await db.PushDeviceTokens
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(t => t.Token == tokenValue, ct);

            if (existing is not null)
            {
                existing.ReassignOrRefresh(tenantContext.TenantId, userId, request.Platform, request.DeviceId, request.AppVersion, now, request.Language);
            }
            else
            {
                db.PushDeviceTokens.Add(PushDeviceToken.Create(
                    tenantContext.TenantId, userId, request.Platform, tokenValue, request.DeviceId, request.AppVersion, now, request.Language));
            }

            await db.SaveChangesAsync(ct);
        }

        return Result.Success();
    }

    public async Task<Result> UnregisterDeviceAsync(UnregisterPushDeviceRequest request, CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        var query = db.PushDeviceTokens.Where(t => t.IsActive);
        if (!string.IsNullOrWhiteSpace(request.Token))
        {
            var trimmed = request.Token.Trim();
            query = query.Where(t => t.Token == trimmed);
        }
        else if (!string.IsNullOrWhiteSpace(request.DeviceId))
        {
            var deviceId = request.DeviceId.Trim();
            query = query.Where(t => t.DeviceId == deviceId);
        }

        var matches = await query.ToListAsync(ct);
        foreach (var token in matches)
        {
            token.Revoke(now);
        }

        if (matches.Count > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        return Result.Success();
    }

    public async Task RevokeAllForUserAsync(Guid userId, CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        await db.PushDeviceTokens
            .IgnoreQueryFilters()
            .Where(t => t.UserId == userId && t.IsActive)
            .ExecuteUpdateAsync(set => set
                .SetProperty(t => t.IsActive, false)
                .SetProperty(t => t.RevokedAtUtc, now), ct);
    }

    public async Task RevokeForUserDeviceAsync(Guid userId, string deviceId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(deviceId))
        {
            return;
        }

        var trimmed = deviceId.Trim();
        var now = clock.UtcNow;
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        await db.PushDeviceTokens
            .IgnoreQueryFilters()
            .Where(t => t.UserId == userId && t.DeviceId == trimmed && t.IsActive)
            .ExecuteUpdateAsync(set => set
                .SetProperty(t => t.IsActive, false)
                .SetProperty(t => t.RevokedAtUtc, now), ct);
    }
}

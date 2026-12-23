using Microsoft.EntityFrameworkCore;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.PlatformAdmin.Application;

public interface IPlatformContentModerationService
{
    Task<PagedResult<ModeratablePostItem>> ListPublishedPostsAsync(string? search, Guid? developerId, int page, int pageSize, CancellationToken ct = default);
    Task<Result<PostModerationRecordDto>> RemoveViolatingPostAsync(Guid postId, ModerateRemovePostRequest request, CancellationToken ct = default);
    Task<PagedResult<PostModerationRecordDto>> ListModerationHistoryAsync(int page, int pageSize, CancellationToken ct = default);

    Task<IReadOnlyList<PlatformAnnouncementDto>> ListAnnouncementsForAdminAsync(CancellationToken ct = default);
    Task<IReadOnlyList<PlatformAnnouncementDto>> ListActiveAnnouncementsForViewerAsync(CancellationToken ct = default);
    Task<Result<PlatformAnnouncementDto>> CreateAnnouncementAsync(SavePlatformAnnouncementRequest request, CancellationToken ct = default);
    Task<Result<PlatformAnnouncementDto>> UpdateAnnouncementAsync(Guid announcementId, SavePlatformAnnouncementRequest request, CancellationToken ct = default);
    Task<Result> DeleteAnnouncementAsync(Guid announcementId, CancellationToken ct = default);
}

public sealed class PlatformContentModerationService(
    PlatformAdminDbContext db,
    ICatalogAdminBridge catalogBridge,
    IAnnouncementBroadcastBridge announcementBroadcast,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IPlatformContentModerationService
{
    public Task<PagedResult<ModeratablePostItem>> ListPublishedPostsAsync(
        string? search,
        Guid? developerId,
        int page,
        int pageSize,
        CancellationToken ct = default)
        => catalogBridge.ListModeratablePostsAsync(search, developerId, page, pageSize, ct);

    public async Task<Result<PostModerationRecordDto>> RemoveViolatingPostAsync(
        Guid postId,
        ModerateRemovePostRequest request,
        CancellationToken ct = default)
    {
        if (tenantContext.UserId is not { } adminUserId)
        {
            return Error.Forbidden("PLATFORM_ADMIN_ONLY", "Only Platform Administrators may moderate content.");
        }

        var archived = await catalogBridge.ArchiveViolatingPostAsync(postId, ct);
        if (archived.IsFailure)
        {
            return archived.Error;
        }

        var now = clock.UtcNow;
        var record = PostModerationRecord.Create(
            archived.Value.PostId,
            archived.Value.DeveloperTenantId,
            archived.Value.DeveloperName,
            archived.Value.PostTitle,
            request.Reason,
            adminUserId,
            now);

        db.PostModerationRecords.Add(record);
        db.AddAuditEntry(clock, new AuditEntry(
            "ContentModeration.PostRemoved",
            "Post",
            postId.ToString(),
            NewValuesJson: AuditJson.Serialize(new
            {
                record.DeveloperTenantId,
                record.DeveloperName,
                record.PostTitle,
                record.Reason
            })));

        await db.SaveChangesAsync(ct);

        return new PostModerationRecordDto(
            record.Id,
            record.PostId,
            record.DeveloperTenantId,
            record.DeveloperName,
            record.PostTitle,
            record.Reason,
            record.ModeratedByAdminId,
            record.ModeratedAtUtc);
    }

    public async Task<PagedResult<PostModerationRecordDto>> ListModerationHistoryAsync(
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.PostModerationRecords.AsNoTracking();
        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(r => r.ModeratedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new PostModerationRecordDto(
                r.Id,
                r.PostId,
                r.DeveloperTenantId,
                r.DeveloperName,
                r.PostTitle,
                r.Reason,
                r.ModeratedByAdminId,
                r.ModeratedAtUtc))
            .ToListAsync(ct);

        return new PagedResult<PostModerationRecordDto>(items, total, page, pageSize);
    }

    public async Task<IReadOnlyList<PlatformAnnouncementDto>> ListAnnouncementsForAdminAsync(CancellationToken ct = default)
    {
        return await db.PlatformAnnouncements.AsNoTracking()
            .OrderByDescending(a => a.CreatedAtUtc)
            .Take(100)
            .Select(a => new PlatformAnnouncementDto(
                a.Id, a.TitleEn, a.TitleAr, a.BodyEn, a.BodyAr,
                a.Audience, a.Severity, a.StartsAtUtc, a.EndsAtUtc,
                a.IsActive, a.CreatedByAdminId, a.BroadcastRecipientCount,
                a.CreatedAtUtc, a.UpdatedAtUtc))
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<PlatformAnnouncementDto>> ListActiveAnnouncementsForViewerAsync(CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        var query = db.PlatformAnnouncements.AsNoTracking()
            .Where(a => a.IsActive
                && a.StartsAtUtc <= now
                && (a.EndsAtUtc == null || a.EndsAtUtc > now));

        if (tenantContext.CompanyType == CompanyType.Developer)
        {
            query = query.Where(a => a.Audience == AnnouncementAudience.All || a.Audience == AnnouncementAudience.Developers);
        }
        else if (tenantContext.CompanyType == CompanyType.Brokerage)
        {
            query = query.Where(a => a.Audience == AnnouncementAudience.All || a.Audience == AnnouncementAudience.Brokerages);
        }

        return await query
            .OrderByDescending(a => a.Severity)
            .ThenByDescending(a => a.StartsAtUtc)
            .Take(10)
            .Select(a => new PlatformAnnouncementDto(
                a.Id, a.TitleEn, a.TitleAr, a.BodyEn, a.BodyAr,
                a.Audience, a.Severity, a.StartsAtUtc, a.EndsAtUtc,
                a.IsActive, a.CreatedByAdminId, a.BroadcastRecipientCount,
                a.CreatedAtUtc, a.UpdatedAtUtc))
            .ToListAsync(ct);
    }

    public async Task<Result<PlatformAnnouncementDto>> CreateAnnouncementAsync(
        SavePlatformAnnouncementRequest request,
        CancellationToken ct = default)
    {
        if (tenantContext.UserId is not { } adminUserId)
        {
            return Error.Forbidden("PLATFORM_ADMIN_ONLY", "Only Platform Administrators may manage announcements.");
        }

        var announcement = PlatformAnnouncement.Create(
            request.TitleEn,
            request.TitleAr,
            request.BodyEn,
            request.BodyAr,
            request.Audience,
            request.Severity,
            request.StartsAtUtc,
            request.EndsAtUtc,
            request.IsActive,
            adminUserId);

        db.PlatformAnnouncements.Add(announcement);

        var notifiedCount = 0;
        if (request.NotifyAudience && request.IsActive && request.StartsAtUtc > clock.UtcNow)
        {
            announcement.NotifyLater();
        }
        else if (request.NotifyAudience && request.IsActive)
        {
            notifiedCount = await announcementBroadcast.BroadcastPlatformAnnouncementAsync(
                announcement.Id,
                announcement.TitleEn,
                announcement.TitleAr,
                announcement.BodyEn,
                announcement.BodyAr,
                (byte)announcement.Audience,
                ct);
            announcement.RecordBroadcast(notifiedCount);
        }

        db.AddAuditEntry(clock, new AuditEntry(
            "PlatformAnnouncement.Created",
            nameof(PlatformAnnouncement),
            announcement.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new
            {
                announcement.TitleEn,
                announcement.Audience,
                announcement.Severity,
                announcement.IsActive,
                BroadcastRecipientCount = notifiedCount
            })));

        await db.SaveChangesAsync(ct);

        return ToDto(announcement);
    }

    public async Task<Result<PlatformAnnouncementDto>> UpdateAnnouncementAsync(
        Guid announcementId,
        SavePlatformAnnouncementRequest request,
        CancellationToken ct = default)
    {
        var announcement = await db.PlatformAnnouncements.FirstOrDefaultAsync(a => a.Id == announcementId, ct);
        if (announcement is null)
        {
            return PlatformAdminErrors.AnnouncementNotFound;
        }

        var prev = new { announcement.TitleEn, announcement.Audience, announcement.Severity, announcement.IsActive };
        announcement.Update(
            request.TitleEn,
            request.TitleAr,
            request.BodyEn,
            request.BodyAr,
            request.Audience,
            request.Severity,
            request.StartsAtUtc,
            request.EndsAtUtc,
            request.IsActive);

        if (request.NotifyAudience && request.IsActive && request.StartsAtUtc > clock.UtcNow)
        {
            announcement.NotifyLater();
        }
        else if (request.NotifyAudience && request.IsActive)
        {
            var count = await announcementBroadcast.BroadcastPlatformAnnouncementAsync(
                announcement.Id,
                announcement.TitleEn,
                announcement.TitleAr,
                announcement.BodyEn,
                announcement.BodyAr,
                (byte)announcement.Audience,
                ct);
            announcement.RecordBroadcast(count);
        }

        db.AddAuditEntry(clock, new AuditEntry(
            "PlatformAnnouncement.Updated",
            nameof(PlatformAnnouncement),
            announcement.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(prev),
            NewValuesJson: AuditJson.Serialize(new
            {
                announcement.TitleEn,
                announcement.Audience,
                announcement.Severity,
                announcement.IsActive
            })));

        await db.SaveChangesAsync(ct);
        return ToDto(announcement);
    }

    public async Task<Result> DeleteAnnouncementAsync(Guid announcementId, CancellationToken ct = default)
    {
        var announcement = await db.PlatformAnnouncements.FirstOrDefaultAsync(a => a.Id == announcementId, ct);
        if (announcement is null)
        {
            return Result.Failure(PlatformAdminErrors.AnnouncementNotFound);
        }

        announcement.SoftDelete(clock.UtcNow, tenantContext.UserId);
        db.AddAuditEntry(clock, new AuditEntry(
            "PlatformAnnouncement.Deleted",
            nameof(PlatformAnnouncement),
            announcement.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { announcement.TitleEn })));

        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    private static PlatformAnnouncementDto ToDto(PlatformAnnouncement a) => new(
        a.Id, a.TitleEn, a.TitleAr, a.BodyEn, a.BodyAr,
        a.Audience, a.Severity, a.StartsAtUtc, a.EndsAtUtc,
        a.IsActive, a.CreatedByAdminId, a.BroadcastRecipientCount,
        a.CreatedAtUtc, a.UpdatedAtUtc);
}

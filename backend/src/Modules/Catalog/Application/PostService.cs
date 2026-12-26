using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Catalog.Application;

public interface IPostService
{
    Task<IReadOnlyList<PostDto>> PostsAsync(PostStatus? status, Guid? projectId, CancellationToken ct = default);
    Task<Result<PostDto>> PostAsync(Guid id, CancellationToken ct = default);
    Task<Result<PostDto>> CreatePostAsync(SavePostRequest request, CancellationToken ct = default);
    Task<Result<PostDto>> UpdatePostAsync(Guid id, SavePostRequest request, CancellationToken ct = default);
    Task<Result<PostDto>> SetPostStatusAsync(Guid id, SetPostStatusRequest request, CancellationToken ct = default);
    Task<Result<PostDto>> SetPostVisibilityAsync(Guid id, SetVisibilityRequest request, CancellationToken ct = default);
    Task<Result> DeletePostAsync(Guid id, CancellationToken ct = default);
}

public sealed class PostService(
    CatalogDbContext db,
    ITenantContext tenant,
    IDateTimeProvider clock,
    IPermissionEvaluator permissions,
    ICompanyEntitlementReader entitlements) : IPostService
{
    private const int MaxListSize = 200;

    public async Task<IReadOnlyList<PostDto>> PostsAsync(PostStatus? status, Guid? projectId, CancellationToken ct = default)
    {
        var query = db.Posts.AsNoTracking();
        if (status.HasValue)
        {
            query = query.Where(p => p.Status == status.Value);
        }

        if (projectId.HasValue)
        {
            query = query.Where(p => p.ProjectId == projectId.Value);
        }

        return await ProjectPostDtos(query.OrderByDescending(p => p.CreatedAtUtc).Take(MaxListSize)).ToListAsync(ct);
    }

    public async Task<Result<PostDto>> PostAsync(Guid id, CancellationToken ct = default)
        => await ProjectPostDtos(db.Posts.AsNoTracking().Where(p => p.Id == id)).FirstOrDefaultAsync(ct) is { } dto
            ? dto
            : CatalogErrors.PostNotFound;

    public async Task<Result<PostDto>> CreatePostAsync(SavePostRequest request, CancellationToken ct = default)
    {
        var linked = await ValidatePostLinksAsync(request.ProjectId, request.UnitId, ct);
        if (linked.IsFailure)
        {
            return linked.Error;
        }

        if (await entitlements.FindStopAsync(tenant.TenantId!.Value, ct) is { } stopped)
        {
            return stopped;
        }

        var post = Post.Create(tenant.TenantId!.Value, request.ToDetails());
        db.Posts.Add(post);
        db.AddAuditEntry(clock, new AuditEntry("POST_CREATED", nameof(Post), post.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { post.Title, post.Type, post.ProjectId, post.UnitId })));
        await db.SaveChangesAsync(ct);
        return await PostAsync(post.Id, ct);
    }

    public async Task<Result<PostDto>> UpdatePostAsync(Guid id, SavePostRequest request, CancellationToken ct = default)
    {
        var post = await db.Posts.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (post is null)
        {
            return CatalogErrors.PostNotFound;
        }

        var linked = await ValidatePostLinksAsync(request.ProjectId, request.UnitId, ct);
        if (linked.IsFailure)
        {
            return linked.Error;
        }

        if (request.RowVersion is not null)
        {
            db.Entry(post).Property(nameof(Post.RowVersion)).OriginalValue = request.RowVersion;
        }

        var before = new { post.Title, post.Type, post.ProjectId, post.UnitId };
        post.Update(request.ToDetails());
        db.AddAuditEntry(clock, new AuditEntry("POST_UPDATED", nameof(Post), post.Id.ToString(),
            AuditJson.Serialize(before), AuditJson.Serialize(new { post.Title, post.Type, post.ProjectId, post.UnitId })));

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return CatalogErrors.ProjectChanged;
        }

        return await PostAsync(post.Id, ct);
    }

    public async Task<Result<PostDto>> SetPostStatusAsync(Guid id, SetPostStatusRequest request, CancellationToken ct = default)
    {
        if (!Enum.IsDefined(request.Status))
        {
            return Error.Validation("VALIDATION_FAILED", "Unknown post status.");
        }

        var post = await db.Posts.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (post is null)
        {
            return CatalogErrors.PostNotFound;
        }

        var now = clock.UtcNow;
        if (request.Status == PostStatus.Scheduled && (request.ScheduledForUtc is null || request.ScheduledForUtc.Value <= now))
        {
            return CatalogErrors.InvalidSchedule;
        }

        if (request.Status is PostStatus.Published or PostStatus.Scheduled
            && await entitlements.FindStopAsync(post.TenantId, ct) is { } stopped)
        {
            return stopped;
        }

        var before = new { post.Status, post.ScheduledForUtc };
        post.SetStatus(request.Status, request.ScheduledForUtc, now);
        db.AddAuditEntry(clock, new AuditEntry("POST_STATUS_CHANGED", nameof(Post), post.Id.ToString(),
            AuditJson.Serialize(before), AuditJson.Serialize(new { post.Status, post.ScheduledForUtc })));
        if (request.Status == PostStatus.Published && post.ProjectId is { } pid)
        {
            db.AddOutboxEvent(new ProjectUpdatedEvent(Guid.CreateVersion7(), now, pid, "post", 0));
        }

        await db.SaveChangesAsync(ct);
        return await PostAsync(post.Id, ct);
    }

    public async Task<Result<PostDto>> SetPostVisibilityAsync(Guid id, SetVisibilityRequest request, CancellationToken ct = default)
    {
        var post = await db.Posts.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (post is null)
        {
            return CatalogErrors.PostNotFound;
        }

        var earlyAccess = request.Mode == VisibilityMode.PlatformVipEarlyAccess;
        if (!Enum.IsDefined(request.Mode) || (earlyAccess && request.DurationHours is not (24 or 48)))
        {
            return CatalogErrors.InvalidDuration;
        }

        var needsToggle = earlyAccess || (post.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && request.Mode == VisibilityMode.Public);
        var allowed = (needsToggle && await HasAsync(P.Visibility.EarlyAccessToggle, ct))
            || (!earlyAccess && await HasAsync(P.Visibility.ManageMode, ct));
        if (!allowed)
        {
            return CatalogErrors.Forbidden;
        }

        if (request.Mode == VisibilityMode.MyVipPartnersOnly
            && await entitlements.FindLockAsync(tenant.TenantId!.Value, PlanFeatures.VipPartners, ct) is { } locked)
        {
            return locked;
        }

        var before = new { post.VisibilityMode, post.EarlyAccessEndsAtUtc };
        post.SetVisibility(request.Mode, earlyAccess ? clock.UtcNow.AddHours(request.DurationHours!.Value) : null);
        db.AddAuditEntry(clock, new AuditEntry("VISIBILITY_CHANGED", nameof(Post), post.Id.ToString(),
            AuditJson.Serialize(before), AuditJson.Serialize(new { post.VisibilityMode, post.EarlyAccessEndsAtUtc })));
        await db.SaveChangesAsync(ct);
        return await PostAsync(post.Id, ct);
    }

    public async Task<Result> DeletePostAsync(Guid id, CancellationToken ct = default)
    {
        var post = await db.Posts.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (post is null)
        {
            return Result.Failure(CatalogErrors.PostNotFound);
        }

        db.Posts.Remove(post);
        db.AddAuditEntry(clock, new AuditEntry("POST_DELETED", nameof(Post), post.Id.ToString(),
            AuditJson.Serialize(new { post.Title }), null));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    private async Task<Result> ValidatePostLinksAsync(Guid? projectId, Guid? unitId, CancellationToken ct)
    {
        if (projectId.HasValue && !await db.Projects.AsNoTracking().AnyAsync(p => p.Id == projectId.Value, ct))
        {
            return Result.Failure(CatalogErrors.ProjectNotFound);
        }

        if (unitId.HasValue && !await db.Units.AsNoTracking().AnyAsync(u => u.Id == unitId.Value && (!projectId.HasValue || u.ProjectId == projectId.Value), ct))
        {
            return Result.Failure(CatalogErrors.UnitNotFound);
        }

        return Result.Success();
    }

    private IQueryable<PostDto> ProjectPostDtos(IQueryable<Post> query)
        => query.Select(p => new PostDto(
            p.Id, p.Title, p.Body, p.Type, p.Status, p.VisibilityMode, p.EarlyAccessEndsAtUtc,
            p.ProjectId, p.ProjectId == null ? null : db.Projects.Where(pr => pr.Id == p.ProjectId).Select(pr => pr.Name).FirstOrDefault(),
            p.UnitId, p.UnitId == null ? null : db.Units.Where(u => u.Id == p.UnitId).Select(u => u.Code).FirstOrDefault(),
            p.ScheduledForUtc, p.PublishedAtUtc, p.CreatedAtUtc, p.RowVersion));

    private Task<bool> HasAsync(string permission, CancellationToken ct)
        => permissions.HasPermissionAsync(tenant, permission, ct);
}

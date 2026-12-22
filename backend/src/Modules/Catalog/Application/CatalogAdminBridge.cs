using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using SharedPaged = Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application;

/// <summary>
/// Cross-module bridge owned by Catalog for Platform Admin analytics, sponsorable Launch Boost pickers,
/// and content moderation (strictly NO price, unit availability, or commercial decision mutations per BR-06).
/// </summary>
public sealed class CatalogAdminBridge(
    CatalogDbContext db,
    ICompanyDirectory companies,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock) : ICatalogAdminBridge
{
    public async Task<CatalogPlatformMetrics> GetCatalogPlatformMetricsAsync(CancellationToken cancellationToken = default)
    {
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();

        var projects = await db.Projects.AsNoTracking().IgnoreQueryFilters()
            .Where(p => !p.IsDeleted)
            .Select(p => p.Status)
            .ToListAsync(cancellationToken);

        var publishedProjectIds = await db.Projects.AsNoTracking().IgnoreQueryFilters()
            .Where(p => !p.IsDeleted && p.Status == ProjectStatus.Published)
            .Select(p => p.Id)
            .ToListAsync(cancellationToken);

        var unitStatuses = await db.Units.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted && publishedProjectIds.Contains(u.ProjectId))
            .Select(u => u.Status)
            .ToListAsync(cancellationToken);

        var publishedPosts = await db.Posts.AsNoTracking().IgnoreQueryFilters()
            .CountAsync(p => !p.IsDeleted && p.Status == PostStatus.Published, cancellationToken);

        return new CatalogPlatformMetrics(
            PublishedProjects: projects.Count(s => s == ProjectStatus.Published),
            DraftProjects: projects.Count(s => s == ProjectStatus.Draft),
            PublishedUnits: unitStatuses.Count,
            AvailableUnits: unitStatuses.Count(s => s == UnitStatus.Available),
            ReservedUnits: unitStatuses.Count(s => s == UnitStatus.Reserved),
            SoldUnits: unitStatuses.Count(s => s == UnitStatus.Sold),
            PublishedPosts: publishedPosts);
    }

    public async Task<IReadOnlyList<SponsorableProjectOption>> ListSponsorableProjectsAsync(
        string? search,
        int take,
        CancellationToken cancellationToken = default)
    {
        take = Math.Clamp(take, 1, 100);
        var now = clock.UtcNow;

        var approvedDevs = await companies.ListApprovedDevelopersAsync(search: null, cancellationToken);
        if (approvedDevs.Count == 0)
        {
            return [];
        }

        var approvedDevMap = approvedDevs.ToDictionary(d => d.Id, d => d.Name);
        var approvedDevIds = approvedDevMap.Keys.ToArray();

        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        var query = db.Projects.AsNoTracking().IgnoreQueryFilters()
            .Where(p => !p.IsDeleted
                && p.Status == ProjectStatus.Published
                && approvedDevIds.Contains(p.TenantId)
                && (p.VisibilityMode == VisibilityMode.Public
                    || p.VisibilityMode == VisibilityMode.SummaryOnly
                    || (p.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && p.EarlyAccessEndsAtUtc <= now)));

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            var matchingDevIds = approvedDevs
                .Where(d => d.Name.Contains(term, StringComparison.OrdinalIgnoreCase))
                .Select(d => d.Id)
                .ToArray();

            query = query.Where(p =>
                p.Name.Contains(term)
                || p.City.Contains(term)
                || p.District.Contains(term)
                || matchingDevIds.Contains(p.TenantId));
        }

        var projects = await query
            .OrderByDescending(p => p.UpdatedAtUtc)
            .Take(take)
            .Select(p => new
            {
                p.Id,
                p.TenantId,
                p.Name,
                p.City,
                p.District,
                p.VisibilityMode
            })
            .ToListAsync(cancellationToken);

        if (projects.Count == 0)
        {
            return [];
        }

        var projectIds = projects.Select(p => p.Id).ToArray();
        var tenantIds = projects.Select(p => p.TenantId).Distinct().ToArray();

        var posts = await db.Posts.AsNoTracking().IgnoreQueryFilters()
            .Where(post => !post.IsDeleted
                && post.Status == PostStatus.Published
                && tenantIds.Contains(post.TenantId)
                && (post.ProjectId == null || projectIds.Contains(post.ProjectId.Value))
                && (post.VisibilityMode == VisibilityMode.Public
                    || post.VisibilityMode == VisibilityMode.SummaryOnly
                    || (post.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && post.EarlyAccessEndsAtUtc <= now)))
            .OrderByDescending(post => post.PublishedAtUtc ?? post.CreatedAtUtc)
            .Select(post => new
            {
                post.Id,
                post.TenantId,
                post.ProjectId,
                post.Title,
                PublishedAtUtc = post.PublishedAtUtc ?? post.CreatedAtUtc
            })
            .ToListAsync(cancellationToken);

        return projects.Select(p =>
        {
            var eligiblePosts = posts
                .Where(post => post.ProjectId == p.Id || (post.ProjectId == null && post.TenantId == p.TenantId))
                .Take(10)
                .Select(post => new SponsorablePostOption(post.Id, post.Title, post.PublishedAtUtc))
                .ToList();

            return new SponsorableProjectOption(
                p.Id,
                p.TenantId,
                approvedDevMap.GetValueOrDefault(p.TenantId, "Developer"),
                p.Name,
                p.City,
                p.District,
                (byte)p.VisibilityMode,
                eligiblePosts);
        }).ToList();
    }

    public async Task<SharedPaged.PagedResult<ModeratablePostItem>> ListModeratablePostsAsync(
        string? search,
        Guid? developerId,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var approvedDevs = await companies.ListApprovedDevelopersAsync(null, cancellationToken);
        var devNames = approvedDevs.ToDictionary(d => d.Id, d => d.Name);

        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        var query = db.Posts.AsNoTracking().IgnoreQueryFilters()
            .Where(p => !p.IsDeleted && p.Status == PostStatus.Published);

        if (developerId.HasValue)
        {
            query = query.Where(p => p.TenantId == developerId.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(p => p.Title.Contains(term) || p.Body.Contains(term));
        }

        var total = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderByDescending(p => p.PublishedAtUtc ?? p.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new
            {
                p.Id,
                p.TenantId,
                p.ProjectId,
                p.Title,
                p.Body,
                p.Type,
                p.Status,
                p.VisibilityMode,
                PublishedAtUtc = p.PublishedAtUtc ?? p.CreatedAtUtc
            })
            .ToListAsync(cancellationToken);

        var projIds = rows.Where(r => r.ProjectId.HasValue).Select(r => r.ProjectId!.Value).Distinct().ToArray();
        var projNames = projIds.Length == 0
            ? new Dictionary<Guid, string>()
            : await db.Projects.AsNoTracking().IgnoreQueryFilters()
                .Where(pr => projIds.Contains(pr.Id))
                .Select(pr => new { pr.Id, pr.Name })
                .ToDictionaryAsync(pr => pr.Id, pr => pr.Name, cancellationToken);

        var items = rows.Select(r => new ModeratablePostItem(
            r.Id,
            r.TenantId,
            devNames.GetValueOrDefault(r.TenantId, "Developer"),
            r.ProjectId,
            r.ProjectId.HasValue ? projNames.GetValueOrDefault(r.ProjectId.Value) : null,
            r.Title,
            r.Body,
            (byte)r.Type,
            (byte)r.Status,
            (byte)r.VisibilityMode,
            r.PublishedAtUtc)).ToList();

        return new SharedPaged.PagedResult<ModeratablePostItem>(items, total, page, pageSize);
    }

    public async Task<Result<ModeratedPostResult>> ArchiveViolatingPostAsync(
        Guid postId,
        CancellationToken cancellationToken = default)
    {
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        var post = await db.Posts.IgnoreQueryFilters()
            .FirstOrDefaultAsync(p => !p.IsDeleted && p.Id == postId, cancellationToken);

        if (post is null)
        {
            return Result<ModeratedPostResult>.Failure(
                Error.NotFound("POST_NOT_FOUND", "The specified post was not found."));
        }

        if (post.Status == PostStatus.Archived)
        {
            return Result<ModeratedPostResult>.Failure(
                Error.Conflict("POST_ALREADY_MODERATED", "This post has already been archived or removed from public view."));
        }

        post.SetStatus(PostStatus.Archived, scheduledForUtc: null, clock.UtcNow);
        await db.SaveChangesAsync(cancellationToken);

        var devName = await companies.GetNameAsync(post.TenantId, cancellationToken) ?? "Developer";
        return Result<ModeratedPostResult>.Success(new ModeratedPostResult(
            post.Id,
            post.TenantId,
            devName,
            post.Title));
    }
}

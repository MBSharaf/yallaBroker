using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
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
            .GroupBy(p => p.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Status, x => x.Count, cancellationToken);

        var units = await db.Units.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted && !u.Project!.IsDeleted && u.Project.Status == ProjectStatus.Published)
            .GroupBy(u => u.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Status, x => x.Count, cancellationToken);

        var publishedPosts = await db.Posts.AsNoTracking().IgnoreQueryFilters()
            .CountAsync(p => !p.IsDeleted && p.Status == PostStatus.Published, cancellationToken);

        return new CatalogPlatformMetrics(
            PublishedProjects: projects.GetValueOrDefault(ProjectStatus.Published),
            DraftProjects: projects.GetValueOrDefault(ProjectStatus.Draft),
            PublishedUnits: units.Values.Sum(),
            AvailableUnits: units.GetValueOrDefault(UnitStatus.Available),
            ReservedUnits: units.GetValueOrDefault(UnitStatus.Reserved),
            SoldUnits: units.GetValueOrDefault(UnitStatus.Sold),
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

    public async Task<SharedPaged.PagedResult<ModeratableProjectItem>> ListModeratableProjectsAsync(
        string? search, int page, int pageSize, CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        var query = db.Projects.AsNoTracking().Where(p => p.Status == ProjectStatus.Published || p.HiddenReason != null);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(p => p.Name.Contains(term) || p.City.Contains(term));
        }

        var total = await query.CountAsync(cancellationToken);
        var rows = await query.OrderBy(p => p.HiddenReason == null).ThenByDescending(p => p.CreatedAtUtc)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(cancellationToken);
        var names = await companies.GetNamesAsync(rows.Select(p => p.TenantId).Distinct().ToArray(), cancellationToken);
        return new SharedPaged.PagedResult<ModeratableProjectItem>(
            rows.Select(p => ToItem(p, names.GetValueOrDefault(p.TenantId) ?? "-")).ToList(), total, page, pageSize);
    }

    public Task<Result<ModeratableProjectItem>> HideProjectAsync(Guid projectId, string reason, CancellationToken cancellationToken = default)
        => ChangeProjectAsync(projectId, project =>
        {
            if (project.Status != ProjectStatus.Published)
            {
                return false;
            }

            project.HideByPlatform(reason, clock.UtcNow);
            Tell(project, "Your project was hidden", "مشروعك اتخفى من السوق", $"{project.Name}: {reason}", $"{project.Name}: {reason}");
            return true;
        }, cancellationToken);

    public Task<Result<ModeratableProjectItem>> ShowProjectAsync(Guid projectId, CancellationToken cancellationToken = default)
        => ChangeProjectAsync(projectId, project =>
        {
            if (project.HiddenReason is null)
            {
                return false;
            }

            project.ShowAgain();
            Tell(project, "Your project is on the market again", "مشروعك رجع للسوق", project.Name, project.Name);
            return true;
        }, cancellationToken);

    private async Task<Result<ModeratableProjectItem>> ChangeProjectAsync(Guid projectId, Func<Project, bool> change, CancellationToken cancellationToken)
    {
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();
        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == projectId, cancellationToken);
        if (project is null)
        {
            return CatalogErrors.ProjectNotFound;
        }

        if (!change(project))
        {
            return Error.Conflict("PROJECT_STATE_CHANGED", "This project is not in the expected state any more. Reload the page.");
        }

        db.AddAuditEntry(clock, new AuditEntry(
            project.HiddenReason is null ? "ContentModeration.ProjectShown" : "ContentModeration.ProjectHidden", nameof(Project), project.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { project.Name, project.HiddenReason })));
        await db.SaveChangesAsync(cancellationToken);
        return ToItem(project, await companies.GetNameAsync(project.TenantId, cancellationToken) ?? "-");
    }

    private void Tell(Project project, string titleEn, string titleAr, string bodyEn, string bodyAr)
        => db.AddOutboxEvent(new CompanyOwnerNoticeDomainEvent(
            Guid.CreateVersion7(), clock.UtcNow, project.TenantId, titleEn, titleAr, bodyEn, bodyAr, $"/portal/projects/{project.Id}"), project.TenantId);

    private static ModeratableProjectItem ToItem(Project p, string developerName)
        => new(p.Id, p.TenantId, developerName, p.Name, p.City, p.HiddenReason, p.HiddenAtUtc);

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

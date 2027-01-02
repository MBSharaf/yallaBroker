using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Caching.Memory;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Catalog.Application;

/// <summary>
/// Finds which units a search shows, and how many there are, in a market of hundreds of thousands.
/// The policies of the database look at every row they pass, which took several processor seconds per search. So this part asks
/// past them, with the visibility rules of the application, and gives back ids and a number only.
/// The caller reads the units behind the ids under the policies: a unit they hide stays hidden.
/// </summary>
public sealed class MarketUnitSearch(CatalogDbContext db, TenantContext tenantContext, IMemoryCache cache, MarketVersion version)
{
    /// <summary>With more projects than this the units are met often enough in the order of the index.</summary>
    private const int MaxProjectsToName = 300;

    /// <summary>Compares byte by byte, which is many times faster than the rules of a language. Codes are compared in capitals.</summary>
    private const string ByteOrder = "Latin1_General_100_BIN2";
    /// <summary>After this many rows, several processors that sort are quicker than one that walks.</summary>
    private const int FarPage = 2_000;
    private static readonly TimeSpan KeepHits = TimeSpan.FromSeconds(30);

    /// <param name="Projects">The projects with units that match, unless there are too many to name.</param>
    /// <param name="Named">Those of them that match the searched word themselves, so all their units do.</param>
    private sealed record Hits(int Total, Guid[]? Projects, Guid[] Named);

    public async Task<(List<Guid> PageIds, int TotalCount)> FindAsync(
        MarketplaceUnitFilter filter,
        MarketViewer viewer,
        IReadOnlyList<ApprovedDeveloperSummary> developers,
        int page,
        int pageSize,
        DateTime now,
        CancellationToken ct)
    {
        var term = string.IsNullOrWhiteSpace(filter.Search) ? null : filter.Search.Trim();
        var matchedDevelopers = term is null
            ? []
            : developers.Where(d => d.Name.Contains(term, StringComparison.OrdinalIgnoreCase)).Select(d => d.Id).ToArray();

        using var bypass = tenantContext.BeginTemporarySystemBypass();
        // STRICT anti-leakage: SummaryOnly units & units in SummaryOnly projects are EXCLUDED from individual unit search & totalCount!
        var units = UnitsOf(filter, viewer, now);
        var projects = ProjectsOf(filter, viewer, now);
        var named = term is null ? projects : NamedAs(projects, term, matchedDevelopers);

        // These two filters ask about the unit and its project together, so they can not be counted per project.
        if (filter.EarlyAccessOnly || filter.HasOffersOnly)
        {
            units = OnlySpecial(units, filter, now).Where(u => projects.Any(p => p.Id == u.ProjectId));
            units = term is null ? units : units.Where(Either(u => named.Any(p => p.Id == u.ProjectId), CodeContains(term)));
            var total = await units.CountAsync(ct);
            return (await PageAsync(units, filter.SortBy, page, pageSize, total, ct), total);
        }

        var key = (viewer, filter with { Page = 1, PageSize = 0, SortBy = null }, version.Current);
        if (!cache.TryGetValue(key, out Hits? hits) || hits is null)
        {
            hits = await CountAsync(units, projects, named, term, ct);
            cache.Set(key, hits, KeepHits);
        }

        if ((long)(page - 1) * pageSize >= hits.Total)
        {
            return ([], hits.Total);
        }

        if (hits.Projects is { } hitProjects)
        {
            var namedIds = hits.Named;
            units = units.Where(u => hitProjects.Contains(u.ProjectId));
            units = term is null ? units : units.Where(Either(u => namedIds.Contains(u.ProjectId), CodeContains(term)));
        }
        else
        {
            units = units.Where(u => projects.Any(p => p.Id == u.ProjectId));
            units = term is null ? units : units.Where(Either(u => named.Any(p => p.Id == u.ProjectId), CodeContains(term)));
        }

        // Many projects with matches: the page fills up after a few rows of the index, unless the sort is another one.
        var fillsQuickly = hits.Projects is null && (filter.SortBy?.Trim().ToLowerInvariant() is not ("price_asc" or "price_desc" or "area_desc"));
        return (await PageAsync(units, filter.SortBy, page, pageSize, hits.Total, ct, fillsQuickly), hits.Total);
    }

    /// <summary>One pass over the units, counted per project. A join would look the project up for every unit.</summary>
    private static async Task<Hits> CountAsync(IQueryable<Unit> units, IQueryable<Project> projects, IQueryable<Project> named, string? term, CancellationToken ct)
    {
        var visible = (await projects.Select(p => p.Id).ToListAsync(ct)).ToHashSet();
        var namedIds = term is null ? visible : (await named.Select(p => p.Id).ToListAsync(ct)).ToHashSet();
        // All units of a project that is named like the word, and of the other projects the units whose code holds it.
        var ofNamed = namedIds.Count == 0 ? [] : await PerProjectAsync(units, ct);
        var byCode = term is null || namedIds.Count == visible.Count ? [] : await PerProjectAsync(units.Where(CodeContains(term)), ct);

        var found = ofNamed.Where(g => namedIds.Contains(g.ProjectId))
            .Concat(byCode.Where(g => visible.Contains(g.ProjectId) && !namedIds.Contains(g.ProjectId)))
            .ToList();
        var total = found.Sum(g => g.Count);
        if (found.Count > MaxProjectsToName)
        {
            return new Hits(total, null, []);
        }

        var ids = found.Select(g => g.ProjectId).ToArray();
        return new Hits(total, ids, ids.Where(namedIds.Contains).ToArray());
    }

    private sealed record ProjectCount(Guid ProjectId, int Count);

    private static Task<List<ProjectCount>> PerProjectAsync(IQueryable<Unit> units, CancellationToken ct)
        => units.GroupBy(u => u.ProjectId).Select(g => new ProjectCount(g.Key, g.Count())).ToListAsync(ct);

    /// <summary>A page in the second half is counted from the end, so that the last page is as quick as the first.</summary>
    private static async Task<List<Guid>> PageAsync(IQueryable<Unit> units, string? sortBy, int page, int pageSize, int total, CancellationToken ct, bool fillsQuickly = false)
    {
        var skip = (page - 1) * pageSize;
        var take = Math.Min(pageSize, total - skip);
        if (take <= 0)
        {
            return [];
        }

        // Only the ids: sorting complete rows to show 20 of them is much slower.
        if (skip <= total / 2)
        {
            return await Near(InOrder(units, sortBy, backwards: false), skip).Skip(skip).Take(take).Select(u => u.Id).ToListAsync(ct);
        }

        var ids = await Near(InOrder(units, sortBy, backwards: true), total - skip - take).Skip(total - skip - take).Take(take).Select(u => u.Id).ToListAsync(ct);
        ids.Reverse();
        return ids;

        IQueryable<Unit> Near(IQueryable<Unit> ordered, int rowsBefore) => fillsQuickly && rowsBefore < FarPage ? FirstRowsHint.Apply(ordered) : ordered;
    }

    private static IQueryable<Unit> InOrder(IQueryable<Unit> units, string? sortBy, bool backwards)
        => (sortBy?.Trim().ToLowerInvariant(), backwards) switch
        {
            ("price_asc", false) => units.OrderBy(u => u.Price).ThenBy(u => u.Id),
            ("price_asc", true) => units.OrderByDescending(u => u.Price).ThenByDescending(u => u.Id),
            ("price_desc", false) => units.OrderByDescending(u => u.Price).ThenBy(u => u.Id),
            ("price_desc", true) => units.OrderBy(u => u.Price).ThenByDescending(u => u.Id),
            ("area_desc", false) => units.OrderByDescending(u => u.AreaSqm).ThenBy(u => u.Id),
            ("area_desc", true) => units.OrderBy(u => u.AreaSqm).ThenByDescending(u => u.Id),
            (_, false) => units.OrderByDescending(u => EF.Property<DateTime>(u, UnitColumns.ChangedAtUtc)).ThenBy(u => u.Id),
            (_, true) => units.OrderBy(u => EF.Property<DateTime>(u, UnitColumns.ChangedAtUtc)).ThenByDescending(u => u.Id)
        };

    private IQueryable<Project> ProjectsOf(MarketplaceUnitFilter filter, MarketViewer viewer, DateTime now)
    {
        var query = db.VisibleProjects(viewer, now).Where(p => p.VisibilityMode != VisibilityMode.SummaryOnly);
        if (filter.DeveloperId is { } developerId)
        {
            query = query.Where(p => p.TenantId == developerId);
        }

        if (filter.ProjectId is { } projectId)
        {
            query = query.Where(p => p.Id == projectId);
        }

        if (!string.IsNullOrWhiteSpace(filter.City))
        {
            var city = filter.City.Trim();
            query = query.Where(p => p.City.Contains(city));
        }

        if (!string.IsNullOrWhiteSpace(filter.District))
        {
            var district = filter.District.Trim();
            query = query.Where(p => p.District.Contains(district));
        }

        if (filter.ProjectType is { } projectType)
        {
            var type = (ProjectType)projectType;
            query = query.Where(p => p.Type == type);
        }

        return query;
    }

    private static IQueryable<Project> NamedAs(IQueryable<Project> projects, string term, Guid[] matchedDevelopers)
        => projects.Where(p => p.Name.Contains(term) || p.City.Contains(term) || p.District.Contains(term) || matchedDevelopers.Contains(p.TenantId));

    private IQueryable<Unit> UnitsOf(MarketplaceUnitFilter filter, MarketViewer viewer, DateTime now)
    {
        var query = db.OpenUnits(viewer, now).Where(u => u.VisibilityMode != VisibilityMode.SummaryOnly);
        if (filter.DeveloperId is { } developerId)
        {
            query = query.Where(u => u.TenantId == developerId);
        }

        if (filter.ProjectId is { } projectId)
        {
            query = query.Where(u => u.ProjectId == projectId);
        }

        if (filter.UnitType is { } unitType)
        {
            var type = (UnitType)unitType;
            query = query.Where(u => u.Type == type);
        }

        if (filter.MinPrice is { } minPrice)
        {
            query = query.Where(u => u.Price >= minPrice);
        }

        if (filter.MaxPrice is { } maxPrice)
        {
            query = query.Where(u => u.Price <= maxPrice);
        }

        if (filter.MinArea is { } minArea)
        {
            query = query.Where(u => u.AreaSqm >= minArea);
        }

        if (filter.MaxArea is { } maxArea)
        {
            query = query.Where(u => u.AreaSqm <= maxArea);
        }

        if (filter.Bedrooms is { } bedrooms)
        {
            query = query.Where(u => u.Bedrooms == bedrooms);
        }

        if (filter.Status is { } status && status != (byte)UnitStatus.Suspended)
        {
            var wanted = (UnitStatus)status;
            query = query.Where(u => u.Status == wanted);
        }

        return query;
    }

    private IQueryable<Unit> OnlySpecial(IQueryable<Unit> units, MarketplaceUnitFilter filter, DateTime now)
    {
        if (filter.EarlyAccessOnly)
        {
            units = units.Where(u =>
                (u.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && u.EarlyAccessEndsAtUtc > now)
                || (u.Project!.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && u.Project.EarlyAccessEndsAtUtc > now));
        }

        if (filter.HasOffersOnly)
        {
            units = units.Where(u => db.UnitOffers.IgnoreQueryFilters().Any(o =>
                o.IsActive && !o.IsDeleted && (o.EndsAtUtc == null || o.EndsAtUtc > now)
                && o.ProjectId == u.ProjectId && (o.UnitId == null || o.UnitId == u.Id)));
        }

        return units;
    }

    private static Expression<Func<Unit, bool>> CodeContains(string term)
    {
        var capitals = term.ToUpperInvariant();
        return u => EF.Functions.Collate(u.Code.ToUpper(), ByteOrder).Contains(capitals);
    }

    private static Expression<Func<Unit, bool>> Either(Expression<Func<Unit, bool>> first, Expression<Func<Unit, bool>> second)
    {
        var unit = first.Parameters[0];
        var body = new SameUnit(second.Parameters[0], unit).Visit(second.Body);
        return Expression.Lambda<Func<Unit, bool>>(Expression.OrElse(first.Body, body), unit);
    }

    private sealed class SameUnit(ParameterExpression from, ParameterExpression to) : ExpressionVisitor
    {
        protected override Expression VisitParameter(ParameterExpression node) => node == from ? to : base.VisitParameter(node);
    }
}

/// <summary>Grows when something in the market changes, so the totals counted before are not used again by this process.</summary>
public sealed class MarketVersion : SaveChangesInterceptor
{
    private long _current;

    public long Current => Interlocked.Read(ref _current);

    public void Changed() => Interlocked.Increment(ref _current);

    public override int SavedChanges(SaveChangesCompletedEventData eventData, int result)
    {
        Changed();
        return result;
    }

    public override ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData eventData, int result, CancellationToken cancellationToken = default)
    {
        Changed();
        return ValueTask.FromResult(result);
    }
}

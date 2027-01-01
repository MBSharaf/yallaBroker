using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Entities;
using Platform.Shared.Primitives;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Catalog.Application;

public interface IInventoryService
{
    Task<OverviewDto> OverviewAsync(CancellationToken ct = default);
    Task<IReadOnlyList<ProjectDto>> ProjectsAsync(CancellationToken ct = default);
    Task<Result<ProjectDto>> ProjectAsync(Guid id, CancellationToken ct = default);
    Task<Result<ProjectDto>> CreateProjectAsync(SaveProjectRequest request, CancellationToken ct = default);
    Task<Result<ProjectDto>> UpdateProjectAsync(Guid id, SaveProjectRequest request, CancellationToken ct = default);
    Task<Result<ProjectDto>> SetProjectStatusAsync(Guid id, ProjectStatus status, CancellationToken ct = default);
    Task<Result> DeleteProjectAsync(Guid id, CancellationToken ct = default);
    Task<PagedResult<UnitDto>> UnitsAsync(UnitFilter filter, CancellationToken ct = default);
    Task<Result<UnitDto>> UnitAsync(Guid id, CancellationToken ct = default);
    Task<Result<UnitDto>> CreateUnitAsync(CreateUnitRequest request, CancellationToken ct = default);
    Task<Result<UnitDto>> UpdateUnitAsync(Guid id, UpdateUnitRequest request, CancellationToken ct = default);
    Task<Result<UnitDto>> SetPriceAsync(Guid id, SetPriceRequest request, CancellationToken ct = default);
    Task<Result<UnitDto>> SetUnitStatusAsync(Guid id, SetUnitStatusRequest request, CancellationToken ct = default);
    Task<Result> DeleteUnitAsync(Guid id, CancellationToken ct = default);
    Task<Result<UnitHistoryDto>> UnitHistoryAsync(Guid id, CancellationToken ct = default);
    Task<Result<ProjectDto>> SetProjectVisibilityAsync(Guid id, SetVisibilityRequest request, CancellationToken ct = default);
    Task<Result<UnitDto>> SetUnitVisibilityAsync(Guid id, SetVisibilityRequest request, CancellationToken ct = default);
    Task<Result<BulkUpdateUnitsResult>> BulkUpdateUnitsAsync(BulkUpdateUnitsRequest request, CancellationToken ct = default);
}

/// <summary>Projects and units of the signed-in developer. Every query is limited to its tenant by the context.</summary>
public sealed class InventoryService(
    CatalogDbContext db,
    ITenantContext tenant,
    IDateTimeProvider clock,
    IPermissionEvaluator permissions,
    IChatMetricsReader chatMetrics,
    ICrmMetricsReader crmMetrics,
    ICompanyEntitlementReader entitlements,
    IObjectStorage storage,
    PriceGuard priceGuard) : IInventoryService
{
    private const int MaxPageSize = 100;
    private const int MaxProjectsList = 200;
    private const int MaxHistoryItems = 200;
    private const int RecentChangeCount = 8;

    public async Task<OverviewDto> OverviewAsync(CancellationToken ct)
    {
        var projects = await db.Projects.AsNoTracking().GroupBy(p => p.Status).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct);
        var units = await db.Units.AsNoTracking().GroupBy(u => u.Status).Select(g => new { g.Key, Count = g.Count(), Value = g.Sum(u => u.Price) }).ToListAsync(ct);
        var earlyAccess = await db.Units.AsNoTracking().CountAsync(u => u.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess, ct)
            + await db.Projects.AsNoTracking().CountAsync(p => p.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess, ct);

        var prices = await (from h in db.UnitPriceHistory.AsNoTracking()
                            join u in db.Units.AsNoTracking() on h.UnitId equals u.Id
                            orderby h.ChangedAtUtc descending
                            select new RecentChange(u.Code, u.Project!.Name, h.ChangedAtUtc, h.OldPrice, h.NewPrice, null, null))
            .Take(RecentChangeCount).ToListAsync(ct);
        var statuses = await (from h in db.UnitStatusHistory.AsNoTracking()
                              join u in db.Units.AsNoTracking() on h.UnitId equals u.Id
                              orderby h.ChangedAtUtc descending
                              select new RecentChange(u.Code, u.Project!.Name, h.ChangedAtUtc, null, null, h.OldStatus, h.NewStatus))
            .Take(RecentChangeCount).ToListAsync(ct);

        var chatKpis = tenant.TenantId.HasValue
            ? await chatMetrics.GetDeveloperChatKpisAsync(tenant.TenantId.Value, ct)
            : new DeveloperChatKpiSummary(0, 0, 0, 0, 0, 0, 0);
        var crmKpis = tenant.TenantId.HasValue
            ? await crmMetrics.GetDeveloperCrmKpisAsync(tenant.TenantId.Value, ct)
            : new DeveloperCrmKpiSummary(0, 0, 0, 0, 0);

        int Count(UnitStatus status) => units.FirstOrDefault(u => u.Key == status)?.Count ?? 0;
        return new OverviewDto(
            projects.Sum(p => p.Count),
            projects.FirstOrDefault(p => p.Key == ProjectStatus.Published)?.Count ?? 0,
            new UnitCounts(Count(UnitStatus.Available), Count(UnitStatus.Reserved), Count(UnitStatus.Sold), Count(UnitStatus.Suspended)),
            units.FirstOrDefault(u => u.Key == UnitStatus.Available)?.Value ?? 0,
            earlyAccess,
            await db.VipPartners.AsNoTracking().CountAsync(ct),
            prices.Concat(statuses).OrderByDescending(c => c.ChangedAtUtc).Take(RecentChangeCount).ToList(),
            chatKpis.AiActiveCount,
            chatKpis.WaitingForHumanCount,
            chatKpis.HumanActiveCount,
            chatKpis.NewLast24Hours,
            crmKpis.TotalLeads,
            crmKpis.PendingLeads,
            crmKpis.ActiveLeads,
            crmKpis.TotalDeals,
            crmKpis.CompletedDeals);
    }

    public async Task<IReadOnlyList<ProjectDto>> ProjectsAsync(CancellationToken ct)
    {
        var projects = await ProjectDtos(db.Projects.OrderByDescending(p => p.CreatedAtUtc).Take(MaxProjectsList)).ToListAsync(ct);
        var covers = await CoversAsync(CatalogAssetOwnerKind.Project, projects.Select(p => p.Id).ToArray(), ct);
        return projects.Select(p => p with { CoverImageUrl = covers.GetValueOrDefault(p.Id) }).ToList();
    }

    public async Task<Result<ProjectDto>> ProjectAsync(Guid id, CancellationToken ct)
    {
        if (await ProjectDtos(db.Projects.Where(p => p.Id == id)).FirstOrDefaultAsync(ct) is not { } project)
        {
            return CatalogErrors.ProjectNotFound;
        }

        var covers = await CoversAsync(CatalogAssetOwnerKind.Project, [id], ct);
        return project with { CoverImageUrl = covers.GetValueOrDefault(id) };
    }

    /// <summary>One image per owner: its cover, or else its first uploaded picture.</summary>
    private async Task<Dictionary<Guid, string>> CoversAsync(CatalogAssetOwnerKind kind, Guid[] ownerIds, CancellationToken ct)
    {
        var images = await db.CatalogAssets.AsNoTracking()
            .Where(a => a.OwnerKind == kind && ownerIds.Contains(a.OwnerId) && a.ContentType.StartsWith("image/"))
            .OrderByDescending(a => a.Role == CatalogAssetRole.Cover).ThenBy(a => a.SortOrder)
            .Select(a => new { a.OwnerId, a.StorageKey, a.ExternalUrl })
            .ToListAsync(ct);
        return images
            .DistinctBy(a => a.OwnerId)
            .ToDictionary(a => a.OwnerId, a => PhotoLinks.UrlOf(storage, a.StorageKey, a.ExternalUrl, clock.UtcNow));
    }

    private IQueryable<ProjectDto> ProjectDtos(IQueryable<Project> query)
        => query.AsNoTracking().Select(p => new ProjectDto(
            p.Id, p.Name, p.Type, p.City, p.District, p.Description, p.Facilities, p.DeliveryDate, p.DownPaymentPercent,
            p.InstallmentYears, p.Status, p.VisibilityMode, p.EarlyAccessEndsAtUtc,
            db.Units.Count(u => u.ProjectId == p.Id),
            db.Units.Count(u => u.ProjectId == p.Id && u.Status == UnitStatus.Available),
            db.Units.Where(u => u.ProjectId == p.Id && u.Status == UnitStatus.Available).Min(u => (decimal?)u.Price),
            p.RowVersion,
            null,
            p.HiddenReason));

    public async Task<Result<ProjectDto>> CreateProjectAsync(SaveProjectRequest request, CancellationToken ct)
    {
        var tenantId = tenant.TenantId!.Value;
        await using var projectLimit = await db.LockCompanyAsync(tenantId, "project-limit", ct);
        var plan = await entitlements.GetAsync(tenantId, ct);
        if (plan.IsStopped)
        {
            return PlanErrors.PlanRequired;
        }

        if (plan.MaxProjects is { } maxProjects
            && await db.Projects.CountAsync(p => p.TenantId == tenantId, ct) >= maxProjects)
        {
            return CatalogErrors.ProjectLimitReached(maxProjects);
        }

        var project = Project.Create(tenantId, request.ToDetails());
        db.Projects.Add(project);
        Audit("PROJECT_CREATED", project, null, request.ToDetails());
        return await SaveProjectAsync(project, ct);
    }

    public async Task<Result<ProjectDto>> UpdateProjectAsync(Guid id, SaveProjectRequest request, CancellationToken ct)
    {
        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (project is null)
        {
            return CatalogErrors.ProjectNotFound;
        }

        if (request.RowVersion is not null)
        {
            ExpectVersion(project, request.RowVersion);
        }

        project.Update(request.ToDetails());
        Audit("PROJECT_UPDATED", project, null, request.ToDetails());
        return await SaveProjectAsync(project, ct);
    }

    public async Task<Result<ProjectDto>> SetProjectStatusAsync(Guid id, ProjectStatus status, CancellationToken ct)
    {
        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (project is null)
        {
            return CatalogErrors.ProjectNotFound;
        }

        if (project.HiddenReason is not null && status == ProjectStatus.Published)
        {
            return CatalogErrors.ProjectHiddenByPlatform;
        }

        if (status == ProjectStatus.Published && project.Status != status
            && await entitlements.FindStopAsync(project.TenantId, ct) is { } stopped)
        {
            return stopped;
        }

        if (project.Status != status)
        {
            var wasOnSale = project.Status == ProjectStatus.Published;
            Audit("PROJECT_STATUS_CHANGED", project, new { project.Status }, new { Status = status });
            project.SetStatus(status);
            if (status == ProjectStatus.Published)
            {
                Announce(project.Id, "published", 0);
            }
            else if (wasOnSale)
            {
                Announce(project.Id, "closed", 0);
            }
        }

        return await SaveProjectAsync(project, ct);
    }

    public async Task<Result> DeleteProjectAsync(Guid id, CancellationToken ct)
    {
        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (project is null)
        {
            return Result.Failure(CatalogErrors.ProjectNotFound);
        }

        var units = await db.Units.Where(u => u.ProjectId == id).ToListAsync(ct);
        if (units.Any(u => u.Status is UnitStatus.Reserved or UnitStatus.Sold))
        {
            return Result.Failure(CatalogErrors.ProjectHasDeals);
        }

        var pages = await db.DrawingPages.Where(p => p.ProjectId == id).ToListAsync(ct);
        db.DrawingPages.RemoveRange(pages);
        db.Units.RemoveRange(units);
        db.Projects.Remove(project);
        Audit("PROJECT_DELETED", project, new { project.Name, Units = units.Count }, null);
        var deleted = await SaveAsync(CatalogErrors.ProjectChanged, CatalogErrors.ProjectChanged, ct);
        if (deleted.IsSuccess)
        {
            foreach (var page in pages)
            {
                await storage.DeleteObjectAsync(page.StorageKey, ct);
            }
        }

        return deleted;
    }

    private async Task<Result<ProjectDto>> SaveProjectAsync(Project project, CancellationToken ct)
    {
        var saved = await SaveAsync(CatalogErrors.ProjectNameTaken, CatalogErrors.ProjectChanged, ct);
        return saved.IsSuccess ? await ProjectAsync(project.Id, ct) : saved.Error;
    }

    public async Task<PagedResult<UnitDto>> UnitsAsync(UnitFilter filter, CancellationToken ct)
    {
        var page = Math.Max(filter.Page, 1);
        var size = Math.Clamp(filter.PageSize, 1, MaxPageSize);
        var query = db.Units.AsNoTracking();
        if (filter.ProjectId is { } projectId)
        {
            query = query.Where(u => u.ProjectId == projectId);
        }

        if (filter.Status is { } status)
        {
            query = query.Where(u => u.Status == status);
        }

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var search = filter.Search.Trim();
            query = query.Where(u => u.Code.Contains(search));
        }

        // Sort only the IDs: sorting complete rows, descriptions included, is much slower in a large inventory.
        var pageIds = await query.OrderBy(u => u.Project!.Name).ThenBy(u => u.Code)
            .Skip((page - 1) * size).Take(size).Select(u => u.Id).ToListAsync(ct);
        var units = await db.Units.AsNoTracking().Where(u => pageIds.Contains(u.Id)).Select(ToUnitDto).ToListAsync(ct);
        var items = units.OrderBy(u => pageIds.IndexOf(u.Id)).ToList();
        var covers = await CoversAsync(CatalogAssetOwnerKind.Unit, items.Select(u => u.Id).ToArray(), ct);
        return new PagedResult<UnitDto>(
            items.Select(u => u with { CoverImageUrl = covers.GetValueOrDefault(u.Id) }).ToList(), page, size, await query.CountAsync(ct));
    }

    public async Task<Result<UnitDto>> UnitAsync(Guid id, CancellationToken ct)
        => await db.Units.AsNoTracking().Where(u => u.Id == id).Select(ToUnitDto).FirstOrDefaultAsync(ct) is { } dto ? dto : CatalogErrors.UnitNotFound;

    private static readonly Expression<Func<Unit, UnitDto>> ToUnitDto = u => new UnitDto(
        u.Id, u.ProjectId, u.Project!.Name, u.Code, u.Type, u.AreaSqm, u.Bedrooms, u.Bathrooms, u.Floor, u.View, u.Finishing,
        u.Price, u.CurrencyCode, u.DownPayment, u.Description, u.Status, u.VisibilityMode, u.EarlyAccessEndsAtUtc, u.RowVersion, null, u.InstallmentYears, u.CommissionPercent,
        new UnitExtras(u.Phase, u.Building, u.ModelCode, u.FloorPosition, u.FacesStreet, u.Facing, u.OutdoorAreaSqm, u.MaintenanceDeposit, u.DeliveryPayment, u.PaymentFrequency));

    public async Task<Result<UnitDto>> CreateUnitAsync(CreateUnitRequest request, CancellationToken ct)
    {
        var projectStatus = await db.Projects.AsNoTracking()
            .Where(p => p.Id == request.ProjectId)
            .Select(p => (ProjectStatus?)p.Status)
            .FirstOrDefaultAsync(ct);
        if (projectStatus is null)
        {
            return CatalogErrors.ProjectNotFound;
        }

        if (await entitlements.FindStopAsync(tenant.TenantId!.Value, ct) is { } stopped)
        {
            return stopped;
        }

        var unit = Unit.Create(tenant.TenantId!.Value, request.ProjectId, request.ToDetails(), request.Price);
        db.Units.Add(unit);
        Audit("UNIT_CREATED", unit, null, request);
        if (projectStatus == ProjectStatus.Published)
        {
            Announce(unit.ProjectId, "unit_created", 1, unit.Id);
        }

        return await SaveUnitAsync(unit, ct);
    }

    public Task<Result<UnitDto>> UpdateUnitAsync(Guid id, UpdateUnitRequest request, CancellationToken ct)
        => ChangeUnitAsync(id, request.RowVersion, unit =>
        {
            var before = unit.ToDetails();
            unit.Update(request.ToDetails());
            Audit("UNIT_UPDATED", unit, before, unit.ToDetails());
        }, ct);

    public Task<Result<UnitDto>> SetPriceAsync(Guid id, SetPriceRequest request, CancellationToken ct)
        => ChangeUnitAsync(id, request.RowVersion, unit =>
        {
            if (unit.SetPrice(request.Price, ChangeSource.Manual, tenant.UserId, clock.UtcNow) is { } change)
            {
                db.UnitPriceHistory.Add(change);
                Audit("UNIT_PRICE_CHANGED", unit, new { Price = change.OldPrice }, new { Price = change.NewPrice });
                Announce(unit.ProjectId, "prices", 1, unit.Id);
            }
        }, ct, unit => priceGuard.CheckAsync([(unit, request.Price)], ct));

    public Task<Result<UnitDto>> SetUnitStatusAsync(Guid id, SetUnitStatusRequest request, CancellationToken ct)
        => ChangeUnitAsync(id, request.RowVersion, unit =>
        {
            if (unit.SetStatus(request.Status, ChangeSource.Manual, tenant.UserId, clock.UtcNow) is { } change)
            {
                db.UnitStatusHistory.Add(change);
                Audit("UNIT_STATUS_CHANGED", unit, new { Status = change.OldStatus }, new { Status = change.NewStatus });
                Announce(new ProjectUpdatedEvent(Guid.CreateVersion7(), clock.UtcNow, unit.ProjectId, "status", 1, unit.Id, NewStatus: (byte)change.NewStatus));
            }
        }, ct);

    private async Task<Result<UnitDto>> ChangeUnitAsync(Guid id, byte[] rowVersion, Action<Unit> change, CancellationToken ct, Func<Unit, Task<Error?>>? check = null)
    {
        var unit = await db.Units.FirstOrDefaultAsync(u => u.Id == id, ct);
        if (unit is null)
        {
            return CatalogErrors.UnitNotFound;
        }

        // Also when nothing would change: the caller decided on old data, for example a unit just reserved by a colleague.
        if (!unit.RowVersion.AsSpan().SequenceEqual(rowVersion))
        {
            return CatalogErrors.UnitChanged;
        }

        if (check is not null && await check(unit) is { } refused)
        {
            return refused;
        }

        change(unit);
        return await SaveUnitAsync(unit, ct);
    }

    public async Task<Result> DeleteUnitAsync(Guid id, CancellationToken ct)
    {
        var unit = await db.Units.FirstOrDefaultAsync(u => u.Id == id, ct);
        if (unit is null)
        {
            return Result.Failure(CatalogErrors.UnitNotFound);
        }

        if (unit.Status is UnitStatus.Reserved or UnitStatus.Sold)
        {
            return Result.Failure(CatalogErrors.UnitHasDeal);
        }

        db.Units.Remove(unit);
        Audit("UNIT_DELETED", unit, unit.ToDetails(), null);
        return await SaveAsync(CatalogErrors.UnitChanged, CatalogErrors.UnitChanged, ct);
    }

    private async Task<Result<UnitDto>> SaveUnitAsync(Unit unit, CancellationToken ct)
    {
        var saved = await SaveAsync(CatalogErrors.UnitCodeTaken, CatalogErrors.UnitChanged, ct);
        return saved.IsSuccess ? await UnitAsync(unit.Id, ct) : saved.Error;
    }

    public async Task<Result<UnitHistoryDto>> UnitHistoryAsync(Guid id, CancellationToken ct)
    {
        if (!await db.Units.AsNoTracking().AnyAsync(u => u.Id == id, ct))
        {
            return CatalogErrors.UnitNotFound;
        }

        return new UnitHistoryDto(
            await db.UnitPriceHistory.AsNoTracking().Where(h => h.UnitId == id).OrderByDescending(h => h.ChangedAtUtc).Take(MaxHistoryItems)
                .Select(h => new PriceChangeDto(h.OldPrice, h.NewPrice, h.Source, h.ChangedAtUtc)).ToListAsync(ct),
            await db.UnitStatusHistory.AsNoTracking().Where(h => h.UnitId == id).OrderByDescending(h => h.ChangedAtUtc).Take(MaxHistoryItems)
                .Select(h => new StatusChangeDto(h.OldStatus, h.NewStatus, h.Source, h.ChangedAtUtc)).ToListAsync(ct));
    }

    public async Task<Result<ProjectDto>> SetProjectVisibilityAsync(Guid id, SetVisibilityRequest request, CancellationToken ct)
    {
        var project = await db.Projects.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (project is null)
        {
            return CatalogErrors.ProjectNotFound;
        }

        if (await FindPartnersLockAsync(request.Mode, ct) is { } locked)
        {
            return locked;
        }

        var changed = await ChangeVisibilityAsync(project, request, ct);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        if (project.Status == ProjectStatus.Published)
        {
            if (request.Mode == VisibilityMode.PlatformVipEarlyAccess)
            {
                Announce(project.Id, "early_access", 0);
            }
            else if (request.Mode == VisibilityMode.MyVipPartnersOnly)
            {
                Announce(project.Id, "private_vip", 0);
            }
        }

        return await SaveProjectAsync(project, ct);
    }

    public async Task<Result<UnitDto>> SetUnitVisibilityAsync(Guid id, SetVisibilityRequest request, CancellationToken ct)
    {
        var unit = await db.Units.Include(u => u.Project).FirstOrDefaultAsync(u => u.Id == id, ct);
        if (unit is null)
        {
            return CatalogErrors.UnitNotFound;
        }

        if (await FindPartnersLockAsync(request.Mode, ct) is { } locked)
        {
            return locked;
        }

        var changed = await ChangeVisibilityAsync(unit, request, ct);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        if (unit.Project?.Status == ProjectStatus.Published)
        {
            if (request.Mode == VisibilityMode.PlatformVipEarlyAccess)
            {
                Announce(unit.ProjectId, "early_access", 1, unit.Id);
            }
            else if (request.Mode == VisibilityMode.MyVipPartnersOnly)
            {
                Announce(unit.ProjectId, "private_vip", 1, unit.Id);
            }
        }

        return await SaveUnitAsync(unit, ct);
    }

    /// <summary>Atomic manual bulk update across up to 200 units with fine-grained permission enforcement and full history.</summary>
    public async Task<Result<BulkUpdateUnitsResult>> BulkUpdateUnitsAsync(BulkUpdateUnitsRequest request, CancellationToken ct)
    {
        var hasPrice = request.PricePercentDelta.HasValue || request.PriceFixedDelta.HasValue;
        var hasStatus = request.Status.HasValue;
        var hasVisibility = request.VisibilityMode.HasValue;
        if ((!hasPrice && !hasStatus && !hasVisibility)
            || (request.PricePercentDelta.HasValue && request.PriceFixedDelta.HasValue))
        {
            return CatalogErrors.InvalidBulkUpdate;
        }

        if (hasPrice && !await HasAsync(P.Units.PriceEdit, ct))
        {
            return CatalogErrors.Forbidden;
        }

        if (hasStatus && !await HasAsync(P.Units.StatusEdit, ct))
        {
            return CatalogErrors.Forbidden;
        }

        if (hasVisibility && await FindPartnersLockAsync(request.VisibilityMode!.Value, ct) is { } locked)
        {
            return locked;
        }

        var distinctIds = request.UnitIds.Distinct().ToList();
        var units = await db.Units.Where(u => distinctIds.Contains(u.Id)).ToListAsync(ct);
        if (units.Count != distinctIds.Count)
        {
            return CatalogErrors.UnitNotFound;
        }

        if (hasStatus && !request.AllowReopenSold && units.Any(u => u.Status == UnitStatus.Sold && request.Status!.Value != UnitStatus.Sold))
        {
            return CatalogErrors.SoldUnitBlocked;
        }

        decimal NextPrice(Unit unit) => request.PricePercentDelta is { } pct
            ? Math.Round(unit.Price * (1 + pct / 100m), 2)
            : Math.Round(unit.Price + request.PriceFixedDelta!.Value, 2);
        if (hasPrice && await priceGuard.CheckAsync(units.Select(u => (u, NextPrice(u))).ToList(), ct) is { } refused)
        {
            return refused;
        }

        var now = clock.UtcNow;
        var priced = new HashSet<Guid>();
        var moved = new HashSet<Guid>();
        foreach (var unit in units)
        {
            if (hasPrice)
            {
                var nextPrice = NextPrice(unit);
                if (nextPrice <= 0 || nextPrice > UnitDetailsValidator.MaxPrice)
                {
                    return Error.Validation("BULK_PRICE_OUT_OF_RANGE", $"Calculated price for unit {unit.Code} is outside the allowed range.");
                }

                if (unit.SetPrice(nextPrice, ChangeSource.Manual, tenant.UserId, now) is { } priceChange)
                {
                    db.UnitPriceHistory.Add(priceChange);
                    priced.Add(unit.Id);
                    Audit("UNIT_PRICE_CHANGED", unit, new { Price = priceChange.OldPrice }, new { Price = priceChange.NewPrice });
                }
            }

            if (hasStatus && unit.SetStatus(request.Status!.Value, ChangeSource.Manual, tenant.UserId, now) is { } statusChange)
            {
                db.UnitStatusHistory.Add(statusChange);
                moved.Add(unit.Id);
                Audit("UNIT_STATUS_CHANGED", unit, new { Status = statusChange.OldStatus }, new { Status = statusChange.NewStatus });
            }

            if (hasVisibility)
            {
                var vis = await ChangeVisibilityAsync(unit, new SetVisibilityRequest(request.VisibilityMode!.Value, request.DurationHours), ct);
                if (vis.IsFailure)
                {
                    return vis.Error;
                }
            }
        }

        foreach (var projectGroup in units.GroupBy(u => u.ProjectId))
        {
            var pricedHere = projectGroup.Where(u => priced.Contains(u.Id)).Select(u => u.Id).ToList();
            var movedHere = projectGroup.Where(u => moved.Contains(u.Id)).Select(u => u.Id).ToList();
            if (pricedHere.Count > 0)
            {
                Announce(new ProjectUpdatedEvent(Guid.CreateVersion7(), now, projectGroup.Key, "prices", pricedHere.Count, UnitIds: pricedHere));
            }

            if (movedHere.Count > 0)
            {
                Announce(new ProjectUpdatedEvent(Guid.CreateVersion7(), now, projectGroup.Key, "status", movedHere.Count, UnitIds: movedHere, NewStatus: (byte)request.Status!.Value));
            }

            if (hasVisibility)
            {
                Announce(projectGroup.Key, "units", projectGroup.Count());
            }
        }

        var saved = await SaveAsync(CatalogErrors.UnitCodeTaken, CatalogErrors.UnitChanged, ct);
        return saved.IsSuccess ? new BulkUpdateUnitsResult(units.Count, units.Select(u => u.Id).ToList()) : saved.Error;
    }

    private Task<Error?> FindPartnersLockAsync(VisibilityMode mode, CancellationToken ct)
        => mode == VisibilityMode.MyVipPartnersOnly
            ? entitlements.FindLockAsync(tenant.TenantId!.Value, PlanFeatures.VipPartners, ct)
            : Task.FromResult<Error?>(null);

    private async Task<Result> ChangeVisibilityAsync(IVisibleItem item, SetVisibilityRequest request, CancellationToken ct)
    {
        var earlyAccess = request.Mode == VisibilityMode.PlatformVipEarlyAccess;
        if (!Enum.IsDefined(request.Mode) || (earlyAccess && request.DurationHours is not (24 or 48)))
        {
            return Result.Failure(CatalogErrors.InvalidDuration);
        }

        // Ending an early access is part of the same right as starting one.
        var needsToggle = earlyAccess || (item.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && request.Mode == VisibilityMode.Public);
        var allowed = (needsToggle && await HasAsync(P.Visibility.EarlyAccessToggle, ct))
            || (!earlyAccess && await HasAsync(P.Visibility.ManageMode, ct));
        if (!allowed)
        {
            return Result.Failure(CatalogErrors.Forbidden);
        }

        var before = new { item.VisibilityMode, item.EarlyAccessEndsAtUtc };
        item.SetVisibility(request.Mode, earlyAccess ? clock.UtcNow.AddHours(request.DurationHours!.Value) : null);
        Audit("VISIBILITY_CHANGED", item, before, new { item.VisibilityMode, item.EarlyAccessEndsAtUtc });
        return Result.Success();
    }

    private Task<bool> HasAsync(string permission, CancellationToken ct)
        => permissions.HasPermissionAsync(tenant, permission, ct);

    private void ExpectVersion(IHasRowVersion entity, byte[] rowVersion)
        => db.Entry(entity).Property(nameof(IHasRowVersion.RowVersion)).OriginalValue = rowVersion;

    private void Audit(string action, IVisibleItem entity, object? before, object? after)
        => db.AddAuditEntry(clock, new AuditEntry(action, entity.GetType().Name, entity.Id.ToString(),
            before is null ? null : AuditJson.Serialize(before), after is null ? null : AuditJson.Serialize(after)));

    private void Announce(Guid projectId, string change, int units, Guid? unitId = null)
        => Announce(new ProjectUpdatedEvent(Guid.CreateVersion7(), clock.UtcNow, projectId, change, units, unitId));

    private void Announce(ProjectUpdatedEvent update) => db.AddOutboxEvent(update);

    private async Task<Result> SaveAsync(Error duplicate, Error stale, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
            return Result.Success();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Result.Failure(stale);
        }
        catch (DbUpdateException ex) when (ex.IsDuplicateKey())
        {
            return Result.Failure(duplicate);
        }
    }
}

internal static class DbErrors
{
    private const int SqlServerDuplicateIndex = 2601;
    private const int SqlServerDuplicateKey = 2627;

    public static bool IsDuplicateKey(this DbUpdateException exception)
        => exception.InnerException is Microsoft.Data.SqlClient.SqlException { Number: SqlServerDuplicateIndex or SqlServerDuplicateKey }
            || exception.InnerException?.Message.Contains("UNIQUE constraint failed", StringComparison.Ordinal) == true;
}

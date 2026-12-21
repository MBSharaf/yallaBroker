using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Catalog.Application;

/// <summary>
/// Read-only Catalog inventory &amp; project report provider (FR-28 — 100% live DB metrics, AsNoTracking, Select).
/// </summary>
public sealed class CatalogReportReader(
    CatalogDbContext db,
    IDateTimeProvider clock) : ICatalogReportReader
{
    public async Task<DeveloperInventoryReportData> GetDeveloperInventoryReportAsync(
        Guid developerTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        CancellationToken ct = default)
    {
        var now = clock.UtcNow;

        var projects = await db.Projects.AsNoTracking()
            .Where(p => p.TenantId == developerTenantId)
            .OrderByDescending(p => p.CreatedAtUtc)
            .Select(p => new { p.Id, p.Name, p.City, p.Status, p.VisibilityMode })
            .ToListAsync(ct);

        var units = await db.Units.AsNoTracking()
            .Where(u => u.TenantId == developerTenantId)
            .Select(u => new { u.ProjectId, u.Status, u.Price, u.CurrencyCode })
            .ToListAsync(ct);

        var activeOffers = await db.UnitOffers.AsNoTracking()
            .Where(o => o.TenantId == developerTenantId
                && o.IsActive
                && o.StartsAtUtc <= now
                && (o.EndsAtUtc == null || o.EndsAtUtc > now))
            .Select(o => new { o.ProjectId })
            .ToListAsync(ct);

        var publishedPostsInPeriod = await db.Posts.AsNoTracking()
            .CountAsync(p => p.TenantId == developerTenantId
                && p.Status == PostStatus.Published
                && p.CreatedAtUtc >= fromUtc
                && p.CreatedAtUtc <= toUtc, ct);

        var priceChangesInPeriod = await db.UnitPriceHistory.AsNoTracking()
            .CountAsync(h => h.TenantId == developerTenantId
                && h.ChangedAtUtc >= fromUtc
                && h.ChangedAtUtc <= toUtc, ct);

        var vipPartnersCount = await db.VipPartners.AsNoTracking()
            .CountAsync(v => v.TenantId == developerTenantId, ct);

        var unitsByProject = units.GroupBy(u => u.ProjectId).ToDictionary(g => g.Key, g => g.ToList());
        var offersByProject = activeOffers.GroupBy(o => o.ProjectId).ToDictionary(g => g.Key, g => g.Count());

        var projectRows = projects.Select(p =>
        {
            unitsByProject.TryGetValue(p.Id, out var pUnits);
            pUnits ??= [];
            var availUnits = pUnits.Where(u => u.Status == UnitStatus.Available).ToList();
            var soldUnits = pUnits.Where(u => u.Status == UnitStatus.Sold).ToList();
            var currency = pUnits.FirstOrDefault()?.CurrencyCode ?? "EGP";

            return new ProjectInventoryReportRow(
                p.Id,
                p.Name,
                p.City,
                (byte)p.Status,
                (byte)p.VisibilityMode,
                TotalUnits: pUnits.Count,
                AvailableUnits: availUnits.Count,
                ReservedUnits: pUnits.Count(u => u.Status == UnitStatus.Reserved),
                SoldUnits: soldUnits.Count,
                UnavailableUnits: pUnits.Count(u => u.Status == UnitStatus.Suspended),
                MinAvailablePrice: availUnits.Count > 0 ? availUnits.Min(u => u.Price) : null,
                TotalSoldInventoryValue: decimal.Round(soldUnits.Sum(u => u.Price), 2),
                CurrencyCode: currency,
                ActiveOffersCount: offersByProject.GetValueOrDefault(p.Id));
        }).ToList();

        return new DeveloperInventoryReportData(
            TotalProjects: projects.Count,
            PublishedProjects: projects.Count(p => p.Status == ProjectStatus.Published),
            TotalUnits: units.Count,
            AvailableUnits: units.Count(u => u.Status == UnitStatus.Available),
            ReservedUnits: units.Count(u => u.Status == UnitStatus.Reserved),
            SoldUnits: units.Count(u => u.Status == UnitStatus.Sold),
            UnavailableUnits: units.Count(u => u.Status == UnitStatus.Suspended),
            PublishedPostsInPeriod: publishedPostsInPeriod,
            PriceChangesInPeriod: priceChangesInPeriod,
            ActiveOffersCount: activeOffers.Count,
            PrivateVipPartnersCount: vipPartnersCount,
            Projects: projectRows);
    }
}

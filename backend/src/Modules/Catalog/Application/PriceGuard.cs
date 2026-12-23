using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Catalog.Application;

/// <summary>Stops a price drop above the company's limit, on every path that lowers a price, unless the caller may approve it.</summary>
public sealed class PriceGuard(CatalogDbContext db, ITenantContext tenant, IPermissionEvaluator permissions, IDateTimeProvider clock)
{
    /// <summary>Drops are measured from the highest price of this period, so several small drops cannot pass one by one.</summary>
    private static readonly TimeSpan Window = TimeSpan.FromDays(30);

    public static readonly Error NeedsApproval = Error.Conflict("PRICE_NEEDS_APPROVAL", "This price is below your company's limit. Ask a manager to approve it.");

    public async Task<Error?> CheckAsync(IReadOnlyCollection<(Unit Unit, decimal NewPrice)> changes, CancellationToken ct)
    {
        var drops = changes.Where(c => c.NewPrice < c.Unit.Price).ToList();
        if (drops.Count == 0 || await LimitForCallerAsync(ct) is not { } limit)
        {
            return null;
        }

        var ids = drops.Select(d => d.Unit.Id).ToList();
        var since = clock.UtcNow - Window;
        var highest = await db.UnitPriceHistory.AsNoTracking()
            .Where(h => ids.Contains(h.UnitId) && h.ChangedAtUtc >= since)
            .GroupBy(h => h.UnitId)
            .Select(g => new { UnitId = g.Key, Price = g.Max(h => h.OldPrice) })
            .ToDictionaryAsync(h => h.UnitId, h => h.Price, ct);
        return drops.Any(d => IsOver(limit, Math.Max(d.Unit.Price, highest.GetValueOrDefault(d.Unit.Id)), d.NewPrice)) ? NeedsApproval : null;
    }

    /// <summary>A special offer lowers what the client pays, so it has the same limit.</summary>
    public async Task<Error?> CheckOfferAsync(Guid projectId, Guid? unitId, decimal? percent, decimal? amount, decimal? offerPrice, CancellationToken ct)
    {
        if (await LimitForCallerAsync(ct) is not { } limit)
        {
            return null;
        }

        if (percent > limit)
        {
            return NeedsApproval;
        }

        if (amount is null && offerPrice is null)
        {
            return null;
        }

        var prices = db.Units.AsNoTracking().Where(u => u.ProjectId == projectId && (unitId == null || u.Id == unitId) && u.Status != UnitStatus.Sold).Select(u => (decimal?)u.Price);

        // An amount weighs most on the cheapest unit, a fixed price on the most expensive one.
        if (amount is { } off && await prices.MinAsync(ct) is { } cheapest && IsOver(limit, cheapest, cheapest - off))
        {
            return NeedsApproval;
        }

        return offerPrice is { } price && await prices.MaxAsync(ct) is { } dearest && IsOver(limit, dearest, price) ? NeedsApproval : null;
    }

    private async Task<int?> LimitForCallerAsync(CancellationToken ct)
    {
        var limit = await db.PriceRules.AsNoTracking().Select(r => r.MaxDropPercent).FirstOrDefaultAsync(ct);
        return limit is null || await permissions.HasPermissionAsync(tenant, P.Units.PriceApprove, ct) ? null : limit;
    }

    private static bool IsOver(int limitPercent, decimal from, decimal to) => to < from * (100 - limitPercent) / 100m;
}

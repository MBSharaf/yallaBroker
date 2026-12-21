using Microsoft.EntityFrameworkCore;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.Marketplace.Application;

public sealed class MarketplaceBrokerageReader(
    MarketplaceDbContext db,
    IMarketplaceCatalogReader catalog,
    IMarketplaceSavedService savedService) : IMarketplaceBrokerageReader
{
    public async Task<Dictionary<Guid, BrokerSavedCounts>> GetSavedCountsByUsersAsync(
        Guid tenantId,
        IReadOnlyCollection<Guid> userIds,
        CancellationToken ct = default)
    {
        if (userIds.Count == 0)
        {
            return [];
        }

        var distinct = userIds.Distinct().ToArray();
        var grouped = await db.SavedItems.AsNoTracking()
            .Where(s => s.TenantId == tenantId && distinct.Contains(s.UserId))
            .GroupBy(s => new { s.UserId, s.TargetKind })
            .Select(g => new { g.Key.UserId, g.Key.TargetKind, Count = g.Count() })
            .ToListAsync(ct);

        var result = new Dictionary<Guid, BrokerSavedCounts>(distinct.Length);
        foreach (var uid in distinct)
        {
            var projCount = grouped.FirstOrDefault(x => x.UserId == uid && x.TargetKind == SavedTargetKind.Project)?.Count ?? 0;
            var unitCount = grouped.FirstOrDefault(x => x.UserId == uid && x.TargetKind == SavedTargetKind.Unit)?.Count ?? 0;
            result[uid] = new BrokerSavedCounts(projCount, unitCount);
        }

        return result;
    }

    public async Task<MarketplaceDiscoveryCounts> GetDiscoveryCountsAsync(CancellationToken ct = default)
    {
        var devs = await catalog.ListDevelopersAsync(search: null, page: 1, pageSize: 1, ct);
        var projs = await catalog.SearchProjectsAsync(new MarketplaceProjectFilter(Page: 1, PageSize: 1), ct);
        var offers = await catalog.ListActiveOffersAsync(null, null, 1, 1, ct);
        return new MarketplaceDiscoveryCounts(devs.TotalCount, projs.TotalCount, offers.TotalCount);
    }

    public async Task<BrokerageSavedItemsSnapshot> GetMySavedSnapshotAsync(CancellationToken ct = default)
    {
        var saved = await savedService.ListAsync(ct);
        return new BrokerageSavedItemsSnapshot(saved.Projects, saved.Units);
    }
}

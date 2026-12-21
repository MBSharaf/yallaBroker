using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Marketplace.Application;

public interface IMarketplaceDiscoveryService
{
    Task<MarketplaceOverviewResponse> GetOverviewAsync(CancellationToken ct = default);
    Task<PagedResult<MarketplaceFeedItemDto>> GetFeedAsync(Guid? communityId, Guid? developerId, byte? postType, int page, int pageSize, CancellationToken ct = default);
}

public sealed class MarketplaceDiscoveryService(
    IMarketplaceCatalogReader catalog,
    IMarketplaceCommunityService communities,
    IMarketplaceSavedService saved,
    ISponsoredSlotService sponsored,
    ITenantContext tenantContext) : IMarketplaceDiscoveryService
{
    public async Task<MarketplaceOverviewResponse> GetOverviewAsync(CancellationToken ct = default)
    {
        var developers = await catalog.ListDevelopersAsync(search: null, page: 1, pageSize: 1, ct);
        var latestProjects = await catalog.SearchProjectsAsync(new MarketplaceProjectFilter(Page: 1, PageSize: 6), ct);
        var latestOffers = await catalog.ListActiveOffersAsync(developerId: null, projectId: null, page: 1, pageSize: 6, ct);
        var savedCount = await saved.CountAsync(ct);
        var activeCommunities = await communities.ListActiveAsync(ct);
        var featuredSlots = await sponsored.GetActiveFeaturedSlotsAsync(ct);

        return new MarketplaceOverviewResponse(
            IsPlatformVip: tenantContext.IsPlatformVip,
            TotalApprovedDevelopers: developers.TotalCount,
            VisibleProjectsCount: latestProjects.TotalCount,
            ActiveOffersCount: latestOffers.TotalCount,
            SavedItemsCount: savedCount,
            FeaturedSlots: featuredSlots,
            Communities: activeCommunities,
            LatestOffers: latestOffers.Items,
            LatestProjects: latestProjects.Items);
    }

    public async Task<PagedResult<MarketplaceFeedItemDto>> GetFeedAsync(
        Guid? communityId,
        Guid? developerId,
        byte? postType,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IReadOnlyCollection<Guid>? restrictIds = null;
        if (communityId.HasValue)
        {
            restrictIds = await communities.GetPostIdsInCommunityAsync(communityId.Value, ct);
            if (restrictIds.Count == 0)
            {
                return new PagedResult<MarketplaceFeedItemDto>([], 0, Math.Max(1, page), Math.Clamp(pageSize, 1, 50));
            }
        }

        var feedPage = await catalog.ListFeedPostsAsync(
            new MarketplaceFeedFilter(developerId, postType, restrictIds, page, pageSize), ct);

        if (feedPage.Items.Count == 0)
        {
            return new PagedResult<MarketplaceFeedItemDto>([], feedPage.TotalCount, feedPage.Page, feedPage.PageSize);
        }

        var meta = await communities.GetPostCommunityMetadataAsync(
            feedPage.Items.Select(p => p.Id).ToArray(),
            communityId,
            ct);

        var items = feedPage.Items
            .Select(p =>
            {
                var info = meta.TryGetValue(p.Id, out var m) ? m : ((IReadOnlyList<Guid>)[], false);
                return new MarketplaceFeedItemDto(p, info.Item1, info.Item2);
            })
            .OrderByDescending(item => item.IsPinned)
            .ThenByDescending(item => item.Post.PublishedAtUtc)
            .ToList();

        return new PagedResult<MarketplaceFeedItemDto>(items, feedPage.TotalCount, feedPage.Page, feedPage.PageSize);
    }
}

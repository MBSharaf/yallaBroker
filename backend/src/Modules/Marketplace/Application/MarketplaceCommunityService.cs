using Microsoft.EntityFrameworkCore;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Marketplace.Application;

public interface IMarketplaceCommunityService
{
    Task<IReadOnlyList<CommunityDto>> ListActiveAsync(CancellationToken ct = default);
    Task<IReadOnlyList<CommunityDto>> ListAllForAdminAsync(CancellationToken ct = default);
    Task<Result<CommunityDetailDto>> GetDetailBySlugAsync(string slug, int page, int pageSize, CancellationToken ct = default);
    Task<Result<CommunityDto>> CreateAsync(SaveCommunityRequest request, CancellationToken ct = default);
    Task<Result<CommunityDto>> UpdateAsync(Guid id, SaveCommunityRequest request, CancellationToken ct = default);
    Task<Result> ArchiveAsync(Guid id, CancellationToken ct = default);
    Task<Result> AssignPostCommunitiesAsync(Guid postId, AssignPostCommunitiesRequest request, CancellationToken ct = default);
    Task<Result> PinPostAsync(Guid communityId, Guid postId, PinPostRequest request, CancellationToken ct = default);
    Task<IReadOnlyDictionary<Guid, (IReadOnlyList<Guid> CommunityIds, bool IsPinned)>> GetPostCommunityMetadataAsync(IReadOnlyCollection<Guid> postIds, Guid? filterCommunityId, CancellationToken ct = default);
    Task<IReadOnlyList<Guid>> GetPostIdsInCommunityAsync(Guid communityId, CancellationToken ct = default);
}

public sealed class MarketplaceCommunityService(
    MarketplaceDbContext db,
    IMarketplaceCatalogReader catalog,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IMarketplaceCommunityService
{
    public Task<IReadOnlyList<CommunityDto>> ListActiveAsync(CancellationToken ct = default)
        => ListInternalAsync(includeArchivedOrInactive: false, ct);

    public Task<IReadOnlyList<CommunityDto>> ListAllForAdminAsync(CancellationToken ct = default)
        => ListInternalAsync(includeArchivedOrInactive: true, ct);

    public async Task<Result<CommunityDetailDto>> GetDetailBySlugAsync(string slug, int page, int pageSize, CancellationToken ct = default)
    {
        var normalized = Community.NormalizeSlug(slug);
        var community = await db.Communities.AsNoTracking()
            .Where(c => c.Slug == normalized && c.IsActive && !c.IsArchived)
            .Select(c => new CommunityDto(
                c.Id, c.Slug, c.NameEn, c.NameAr, c.DescriptionEn, c.DescriptionAr,
                c.CoverImageUrl, c.PostingRules, c.IsActive, c.IsArchived, c.DisplayOrder,
                db.CommunityPosts.Count(cp => cp.CommunityId == c.Id)))
            .FirstOrDefaultAsync(ct);

        if (community is null)
        {
            return MarketplaceErrors.CommunityNotFound;
        }

        var now = clock.UtcNow;
        var links = await db.CommunityPosts.AsNoTracking()
            .Where(cp => cp.CommunityId == community.Id)
            .Select(cp => new { cp.PostId, IsPinned = cp.IsPinned && (cp.PinnedUntilUtc == null || cp.PinnedUntilUtc > now) })
            .ToListAsync(ct);

        if (links.Count == 0)
        {
            return new CommunityDetailDto(community, [], new PagedResult<MarketplaceFeedItemDto>([], 0, Math.Max(1, page), Math.Clamp(pageSize, 1, 50)));
        }

        var pinnedIds = links.Where(l => l.IsPinned).Select(l => l.PostId).ToHashSet();
        var allPostIds = links.Select(l => l.PostId).Distinct().ToArray();

        var pinnedPage = pinnedIds.Count == 0
            ? new PagedResult<MarketplaceFeedPost>([], 0, 1, 10)
            : await catalog.ListFeedPostsAsync(new MarketplaceFeedFilter(RestrictToPostIds: pinnedIds.ToArray(), Page: 1, PageSize: 10), ct);

        var regularIds = allPostIds.Where(id => !pinnedIds.Contains(id)).ToArray();
        var feedPage = regularIds.Length == 0
            ? new PagedResult<MarketplaceFeedPost>([], 0, Math.Max(1, page), Math.Clamp(pageSize, 1, 50))
            : await catalog.ListFeedPostsAsync(new MarketplaceFeedFilter(RestrictToPostIds: regularIds, Page: page, PageSize: pageSize), ct);

        var pinnedItems = pinnedPage.Items
            .Select(p => new MarketplaceFeedItemDto(p, [community.Id], IsPinned: true))
            .ToList();

        var feedItems = feedPage.Items
            .Select(p => new MarketplaceFeedItemDto(p, [community.Id], IsPinned: false))
            .ToList();

        return new CommunityDetailDto(
            community,
            pinnedItems,
            new PagedResult<MarketplaceFeedItemDto>(feedItems, feedPage.TotalCount, feedPage.Page, feedPage.PageSize));
    }

    public async Task<Result<CommunityDto>> CreateAsync(SaveCommunityRequest request, CancellationToken ct = default)
    {
        var slug = Community.NormalizeSlug(request.Slug);
        if (await db.Communities.AsNoTracking().AnyAsync(c => c.Slug == slug, ct))
        {
            return MarketplaceErrors.CommunitySlugTaken;
        }

        var entity = Community.Create(
            slug, request.NameEn, request.NameAr, request.DescriptionEn, request.DescriptionAr,
            request.CoverImageUrl, request.PostingRules, request.DisplayOrder);

        db.Communities.Add(entity);
        db.AddAuditEntry(clock, new AuditEntry(
            "Community.Created",
            nameof(Community),
            entity.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { entity.Slug, entity.NameEn, entity.NameAr, entity.DisplayOrder })));

        await db.SaveChangesAsync(ct);
        return ToDto(entity, postsCount: 0);
    }

    public async Task<Result<CommunityDto>> UpdateAsync(Guid id, SaveCommunityRequest request, CancellationToken ct = default)
    {
        var entity = await db.Communities.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (entity is null)
        {
            return MarketplaceErrors.CommunityNotFound;
        }

        var prev = AuditJson.Serialize(new { entity.NameEn, entity.NameAr, entity.IsActive, entity.DisplayOrder });
        entity.Update(
            request.NameEn, request.NameAr, request.DescriptionEn, request.DescriptionAr,
            request.CoverImageUrl, request.PostingRules, request.DisplayOrder, request.IsActive);

        db.AddAuditEntry(clock, new AuditEntry(
            "Community.Updated",
            nameof(Community),
            entity.Id.ToString(),
            PreviousValuesJson: prev,
            NewValuesJson: AuditJson.Serialize(new { entity.NameEn, entity.NameAr, entity.IsActive, entity.DisplayOrder })));

        await db.SaveChangesAsync(ct);
        var count = await db.CommunityPosts.AsNoTracking().CountAsync(cp => cp.CommunityId == id, ct);
        return ToDto(entity, count);
    }

    public async Task<Result> ArchiveAsync(Guid id, CancellationToken ct = default)
    {
        var entity = await db.Communities.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (entity is null)
        {
            return Result.Failure(MarketplaceErrors.CommunityNotFound);
        }

        entity.Archive();
        db.AddAuditEntry(clock, new AuditEntry(
            "Community.Archived",
            nameof(Community),
            entity.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { entity.Slug, entity.IsArchived })));

        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> AssignPostCommunitiesAsync(Guid postId, AssignPostCommunitiesRequest request, CancellationToken ct = default)
    {
        if (tenantContext is not { CompanyType: CompanyType.Developer, TenantId: { } developerId })
        {
            return Result.Failure(MarketplaceErrors.Forbidden);
        }

        if (!await catalog.DeveloperOwnsPostAsync(developerId, postId, ct))
        {
            return Result.Failure(MarketplaceErrors.PostNotFound);
        }

        var requestedIds = request.CommunityIds.Distinct().ToArray();
        var validCommunityIds = requestedIds.Length == 0
            ? []
            : await db.Communities.AsNoTracking()
                .Where(c => requestedIds.Contains(c.Id) && c.IsActive && !c.IsArchived)
                .Select(c => c.Id)
                .ToListAsync(ct);

        var existing = await db.CommunityPosts
            .Where(cp => cp.PostId == postId && cp.DeveloperTenantId == developerId)
            .ToListAsync(ct);

        var toRemove = existing.Where(cp => !validCommunityIds.Contains(cp.CommunityId)).ToList();
        if (toRemove.Count > 0)
        {
            db.CommunityPosts.RemoveRange(toRemove);
        }

        var existingCommunityIds = existing.Select(cp => cp.CommunityId).ToHashSet();
        var now = clock.UtcNow;
        foreach (var communityId in validCommunityIds.Where(id => !existingCommunityIds.Contains(id)))
        {
            db.CommunityPosts.Add(CommunityPost.Create(communityId, postId, developerId, tenantContext.UserId, now));
        }

        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> PinPostAsync(Guid communityId, Guid postId, PinPostRequest request, CancellationToken ct = default)
    {
        var link = await db.CommunityPosts.FirstOrDefaultAsync(cp => cp.CommunityId == communityId && cp.PostId == postId, ct);
        if (link is null)
        {
            var communityExists = await db.Communities.AsNoTracking().AnyAsync(c => c.Id == communityId && !c.IsArchived, ct);
            if (!communityExists)
            {
                return Result.Failure(MarketplaceErrors.CommunityNotFound);
            }

            if (!await catalog.IsPublishedPublicPostAsync(postId, ct))
            {
                return Result.Failure(MarketplaceErrors.PinnedPostIneligible);
            }

            link = CommunityPost.Create(communityId, postId, Guid.Empty, tenantContext.UserId, clock.UtcNow);
            db.CommunityPosts.Add(link);
        }

        link.SetPinned(request.IsPinned, request.PinnedUntilUtc);
        db.AddAuditEntry(clock, new AuditEntry(
            request.IsPinned ? "CommunityPost.Pinned" : "CommunityPost.Unpinned",
            nameof(CommunityPost),
            $"{communityId}:{postId}",
            NewValuesJson: AuditJson.Serialize(new { communityId, postId, request.IsPinned, request.PinnedUntilUtc })));

        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<IReadOnlyDictionary<Guid, (IReadOnlyList<Guid> CommunityIds, bool IsPinned)>> GetPostCommunityMetadataAsync(
        IReadOnlyCollection<Guid> postIds,
        Guid? filterCommunityId,
        CancellationToken ct = default)
    {
        if (postIds.Count == 0)
        {
            return new Dictionary<Guid, (IReadOnlyList<Guid>, bool)>();
        }

        var now = clock.UtcNow;
        var rows = await db.CommunityPosts.AsNoTracking()
            .Where(cp => postIds.Contains(cp.PostId))
            .Select(cp => new
            {
                cp.PostId,
                cp.CommunityId,
                IsPinned = cp.IsPinned && (cp.PinnedUntilUtc == null || cp.PinnedUntilUtc > now)
            })
            .ToListAsync(ct);

        return rows
            .GroupBy(r => r.PostId)
            .ToDictionary(
                g => g.Key,
                g => (
                    CommunityIds: (IReadOnlyList<Guid>)g.Select(x => x.CommunityId).Distinct().ToList(),
                    IsPinned: filterCommunityId.HasValue
                        ? g.Any(x => x.CommunityId == filterCommunityId.Value && x.IsPinned)
                        : g.Any(x => x.IsPinned)));
    }

    public async Task<IReadOnlyList<Guid>> GetPostIdsInCommunityAsync(Guid communityId, CancellationToken ct = default)
        => await db.CommunityPosts.AsNoTracking()
            .Where(cp => cp.CommunityId == communityId)
            .Select(cp => cp.PostId)
            .Distinct()
            .ToListAsync(ct);

    private async Task<IReadOnlyList<CommunityDto>> ListInternalAsync(bool includeArchivedOrInactive, CancellationToken ct)
    {
        var query = db.Communities.AsNoTracking();
        if (!includeArchivedOrInactive)
        {
            query = query.Where(c => c.IsActive && !c.IsArchived);
        }

        return await query
            .OrderBy(c => c.DisplayOrder)
            .ThenBy(c => c.NameEn)
            .Select(c => new CommunityDto(
                c.Id, c.Slug, c.NameEn, c.NameAr, c.DescriptionEn, c.DescriptionAr,
                c.CoverImageUrl, c.PostingRules, c.IsActive, c.IsArchived, c.DisplayOrder,
                db.CommunityPosts.Count(cp => cp.CommunityId == c.Id)))
            .ToListAsync(ct);
    }

    private static CommunityDto ToDto(Community c, int postsCount) => new(
        c.Id, c.Slug, c.NameEn, c.NameAr, c.DescriptionEn, c.DescriptionAr,
        c.CoverImageUrl, c.PostingRules, c.IsActive, c.IsArchived, c.DisplayOrder, postsCount);
}

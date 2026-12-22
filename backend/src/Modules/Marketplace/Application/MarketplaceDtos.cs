using Platform.Modules.Marketplace.Domain;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Marketplace.Application;

public sealed record CommunityDto(
    Guid Id,
    string Slug,
    string NameEn,
    string NameAr,
    string? DescriptionEn,
    string? DescriptionAr,
    string? CoverImageUrl,
    string? PostingRules,
    bool IsActive,
    bool IsArchived,
    int DisplayOrder,
    int PostsCount);

public sealed record CommunityDetailDto(
    CommunityDto Community,
    IReadOnlyList<MarketplaceFeedItemDto> PinnedPosts,
    PagedResult<MarketplaceFeedItemDto> Feed);

public sealed record SaveCommunityRequest(
    string Slug,
    string NameEn,
    string NameAr,
    string? DescriptionEn,
    string? DescriptionAr,
    string? CoverImageUrl,
    string? PostingRules,
    int DisplayOrder,
    bool IsActive = true);

public sealed record AssignPostCommunitiesRequest(IReadOnlyList<Guid> CommunityIds);

public sealed record PinPostRequest(bool IsPinned, DateTime? PinnedUntilUtc);

public sealed record SaveItemRequest(SavedTargetKind TargetKind, Guid TargetId);

public sealed record SavedCatalogResponse(
    IReadOnlyList<MarketplaceProjectCard> Projects,
    IReadOnlyList<MarketplaceUnitCard> Units);

public sealed record MarketplaceFeedItemDto(
    MarketplaceFeedPost Post,
    IReadOnlyList<Guid> CommunityIds,
    bool IsPinned);

public sealed record SponsoredSlotDto(
    Guid CampaignId,
    SponsoredTargetType TargetType,
    string BadgeLabelEn,
    string BadgeLabelAr,
    DateTime EndsAtUtc,
    MarketplaceProjectCard Project);

public sealed record CreateSponsoredCampaignRequest(
    SponsoredTargetType TargetType,
    Guid TargetId,
    Guid? PinnedPostId,
    Guid? TargetCommunityId,
    string? BadgeLabelEn,
    string? BadgeLabelAr,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc,
    bool ActivateImmediately = true);

public sealed record UpdateSponsoredCampaignRequest(
    Guid? PinnedPostId,
    Guid? TargetCommunityId,
    string? BadgeLabelEn,
    string? BadgeLabelAr,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc);

public sealed record UpdateCampaignStatusRequest(SponsoredCampaignStatus Status);

public sealed record SponsoredCampaignAdminDto(
    Guid Id,
    Guid DeveloperTenantId,
    SponsoredTargetType TargetType,
    Guid TargetId,
    Guid? PinnedPostId,
    Guid? TargetCommunityId,
    string BadgeLabelEn,
    string BadgeLabelAr,
    DateTime StartsAtUtc,
    DateTime EndsAtUtc,
    SponsoredCampaignStatus Status,
    long TotalImpressions,
    long TotalClicks,
    DateTime CreatedAtUtc,
    string? DeveloperName = null,
    string? ProjectName = null,
    decimal CtrPercent = 0m,
    int IncludedPushes = 0,
    bool IncludesPinnedPost = false);

public sealed record SponsoredCampaignDailyPoint(
    DateOnly DateUtc,
    long Impressions,
    long Clicks,
    decimal CtrPercent);

public sealed record SponsoredCampaignAnalyticsDto(
    SponsoredCampaignAdminDto Campaign,
    IReadOnlyList<SponsoredCampaignDailyPoint> DailySeries);

public sealed record MarketplaceOverviewResponse(
    bool IsPlatformVip,
    int TotalApprovedDevelopers,
    int VisibleProjectsCount,
    int ActiveOffersCount,
    int SavedItemsCount,
    IReadOnlyList<SponsoredSlotDto> FeaturedSlots,
    IReadOnlyList<CommunityDto> Communities,
    IReadOnlyList<MarketplaceOfferItem> LatestOffers,
    IReadOnlyList<MarketplaceProjectCard> LatestProjects);

public static class MarketplaceErrors
{
    public static readonly Error Forbidden = Error.Forbidden("MARKETPLACE_FORBIDDEN", "This action is restricted to authorized brokerage accounts.");
    public static readonly Error CommunityNotFound = Error.NotFound("COMMUNITY_NOT_FOUND", "Community was not found.");
    public static readonly Error CommunitySlugTaken = Error.Conflict("COMMUNITY_SLUG_TAKEN", "A community with this slug already exists.");
    public static readonly Error PostNotFound = Error.NotFound("POST_NOT_FOUND", "Post was not found or is not owned by your company.");
    public static readonly Error TargetNotFound = Error.NotFound("TARGET_NOT_FOUND", "The requested project or unit was not found.");
    public static readonly Error CampaignNotFound = Error.NotFound("CAMPAIGN_NOT_FOUND", "Sponsored campaign was not found.");
    public static readonly Error CampaignTargetIneligible = Error.Validation("CAMPAIGN_TARGET_INELIGIBLE", "Only published public or summary-only projects may be promoted in public featured slots.");
    public static readonly Error PinnedPostIneligible = Error.Validation("PINNED_POST_INELIGIBLE", "Only published public posts may be pinned in a sponsored campaign.");
}

using System.Text.Json.Serialization;
using Platform.Shared.Primitives;

namespace Platform.Shared.Contracts;

public sealed record MarketplaceProjectFilter(
    string? Search = null,
    Guid? DeveloperId = null,
    string? City = null,
    string? District = null,
    byte? ProjectType = null,
    decimal? MinPrice = null,
    decimal? MaxPrice = null,
    bool HasOffersOnly = false,
    bool EarlyAccessOnly = false,
    string? SortBy = null,
    int Page = 1,
    int PageSize = 20);

public sealed record MarketplaceUnitFilter(
    string? Search = null,
    Guid? DeveloperId = null,
    Guid? ProjectId = null,
    string? City = null,
    string? District = null,
    byte? ProjectType = null,
    byte? UnitType = null,
    decimal? MinPrice = null,
    decimal? MaxPrice = null,
    decimal? MinArea = null,
    decimal? MaxArea = null,
    int? Bedrooms = null,
    byte? Status = null,
    bool HasOffersOnly = false,
    bool EarlyAccessOnly = false,
    string? SortBy = null,
    int Page = 1,
    int PageSize = 24);

public sealed record MarketplaceFeedFilter(
    Guid? DeveloperId = null,
    byte? PostType = null,
    IReadOnlyCollection<Guid>? RestrictToPostIds = null,
    int Page = 1,
    int PageSize = 20);

public sealed record MarketplaceAssetItem(
    Guid Id,
    byte Role,
    string FileName,
    string ContentType,
    string Url);

public sealed record MarketplaceOfferItem(
    Guid Id,
    Guid DeveloperId,
    string DeveloperName,
    Guid ProjectId,
    string ProjectName,
    Guid? UnitId,
    string? UnitCode,
    string Title,
    string? Description,
    decimal? DiscountPercent,
    decimal? DiscountAmount,
    decimal? OfferPrice,
    DateTime StartsAtUtc,
    DateTime? EndsAtUtc);

/// <summary>
/// Safe aggregated model for SummaryOnly inventory: exposes unit types and "from" price
/// while strictly omitting UnitCode and exact available unit counts.
/// </summary>
public sealed record MarketplaceUnitTypeSummary(
    byte UnitType,
    int? Bedrooms,
    decimal MinAreaSqm,
    decimal MaxAreaSqm,
    decimal FromPrice,
    string CurrencyCode);

public sealed record MarketplaceProjectCard(
    Guid Id,
    Guid DeveloperId,
    string DeveloperName,
    string Name,
    byte Type,
    string City,
    string District,
    string? CoverImageUrl,
    DateOnly? DeliveryDate,
    decimal? DownPaymentPercent,
    int? InstallmentYears,
    byte VisibilityMode,
    DateTime? EarlyAccessEndsAtUtc,
    bool IsPrivateVipAccess,
    bool IsEarlyAccessActive,
    bool IsSummaryOnly,
    decimal? FromPrice,
    string CurrencyCode,
    int? AvailableUnitsCount,
    int ActiveOfferCount,
    DateTime UpdatedAtUtc);

public sealed record MarketplaceUnitCard(
    Guid Id,
    Guid DeveloperId,
    string DeveloperName,
    Guid ProjectId,
    string ProjectName,
    byte ProjectType,
    string City,
    string District,
    string Code,
    byte UnitType,
    decimal AreaSqm,
    int? Bedrooms,
    int? Bathrooms,
    string? Floor,
    string? View,
    string? Finishing,
    decimal Price,
    string CurrencyCode,
    decimal? DownPayment,
    byte Status,
    byte VisibilityMode,
    DateTime? EarlyAccessEndsAtUtc,
    bool IsPrivateVipAccess,
    bool IsEarlyAccessActive,
    bool HasActiveOffer,
    DateTime UpdatedAtUtc,
    string? CoverImageUrl = null,
    MarketplaceUnitCommission? Commission = null,
    [property: JsonIgnore] decimal? UnitCommissionPercent = null);

/// <summary>What the reader's own brokerage earns on a unit at its current price. The rate is empty for a fixed amount.</summary>
public sealed record MarketplaceUnitCommission(decimal? RatePercent, decimal Amount, decimal BonusAmount);

/// <summary>Owned by Commissions, so that nobody else reads the private plans of a developer.</summary>
public interface IUnitCommissionReader
{
    /// <returns>The commission of each unit that a rule of its developer covers for this brokerage.</returns>
    Task<IReadOnlyDictionary<Guid, MarketplaceUnitCommission>> GetForBrokerageAsync(
        Guid brokerageTenantId, IReadOnlyCollection<MarketplaceUnitCard> units, CancellationToken ct = default);
}

public sealed record MarketplaceProjectDetail(
    MarketplaceProjectCard Summary,
    string? Description,
    string? Facilities,
    string? DeveloperAbout,
    string? DeveloperWebsite,
    string? DeveloperPhone,
    string? DeveloperEmail,
    IReadOnlyList<MarketplaceAssetItem> Assets,
    IReadOnlyList<MarketplaceOfferItem> Offers,
    IReadOnlyList<MarketplaceUnitCard> Units,
    IReadOnlyList<MarketplaceUnitTypeSummary> SummaryOnlyModels);

/// <param name="ProjectInstallmentYears">The years of the unit itself, or of its project when the unit has none.</param>
public sealed record MarketplaceUnitDetail(
    MarketplaceUnitCard Summary,
    string? Description,
    DateOnly? ProjectDeliveryDate,
    decimal? ProjectDownPaymentPercent,
    int? ProjectInstallmentYears,
    IReadOnlyList<MarketplaceAssetItem> Assets,
    IReadOnlyList<MarketplaceOfferItem> Offers,
    MarketplaceUnitExtras? Extras = null,
    MarketplaceUnitDrawing? Drawing = null,
    MarketplaceMasterPlan? MasterPlan = null);

/// <summary>Where the unit is and how it is paid. It identifies the unit, so it is for registered brokerages only.</summary>
/// <param name="PaymentFrequency">1 monthly, 2 quarterly. Empty means monthly.</param>
public sealed record MarketplaceUnitExtras(
    string? Phase,
    string? Building,
    string? ModelCode,
    string? FloorPosition,
    bool? FacesStreet,
    string? Facing,
    decimal? OutdoorAreaSqm,
    decimal? MaintenanceDeposit,
    decimal? DeliveryPayment,
    byte? PaymentFrequency);

/// <summary>Clean buyer-facing unit card with ZERO internal platform IDs, commission data, or VIP metadata.</summary>
public sealed record MarketplaceUnitShareCard(
    string DeveloperName,
    string ProjectName,
    string City,
    string District,
    byte UnitType,
    decimal AreaSqm,
    int? Bedrooms,
    int? Bathrooms,
    string? Floor,
    string? View,
    string? Finishing,
    decimal Price,
    string CurrencyCode,
    decimal? DownPayment,
    int? InstallmentYears,
    DateOnly? DeliveryDate,
    string? CoverImageUrl,
    string ShareTextAr,
    string ShareTextEn);

public sealed record MarketplaceDeveloperCard(
    Guid Id,
    string Name,
    string CountryCode,
    string? About,
    string? Website,
    string? LogoUrl,
    int VisibleProjectsCount,
    int ActiveOffersCount);

public sealed record MarketplaceDeveloperProfile(
    Guid Id,
    string Name,
    string CountryCode,
    string? About,
    string? Website,
    string? Phone,
    string? Email,
    string? LogoUrl,
    string? CoverUrl,
    IReadOnlyList<MarketplaceProjectCard> Projects,
    IReadOnlyList<MarketplaceFeedPost> RecentPosts,
    IReadOnlyList<MarketplaceOfferItem> ActiveOffers);

public sealed record MarketplaceFeedPost(
    Guid Id,
    Guid DeveloperId,
    string DeveloperName,
    Guid? ProjectId,
    string? ProjectName,
    Guid? UnitId,
    string Title,
    string Body,
    byte PostType,
    byte VisibilityMode,
    DateTime? EarlyAccessEndsAtUtc,
    DateTime PublishedAtUtc,
    IReadOnlyList<MarketplaceAssetItem> Assets);

public sealed record SponsorableProjectInfo(
    Guid ProjectId,
    Guid DeveloperTenantId,
    string Name,
    bool IsPublished,
    bool IsPublicOrSummaryOnly,
    bool IsDeveloperApproved = true);

/// <summary>
/// Read-only cross-module contract implemented by Catalog.
/// Executes strictly under the caller's TenantContext (NO SystemBypass for inventory),
/// guaranteeing Dual-Layer enforcement (LINQ + SQL Server RLS) for Dual VIP & SummaryOnly rules.
/// </summary>
public interface IMarketplaceCatalogReader
{
    Task<PagedResult<MarketplaceProjectCard>> SearchProjectsAsync(MarketplaceProjectFilter filter, CancellationToken ct = default);
    Task<MarketplaceProjectDetail?> GetProjectDetailAsync(Guid projectId, CancellationToken ct = default);
    Task<IReadOnlyList<MarketplaceProjectCard>> GetProjectsByIdsAsync(IReadOnlyCollection<Guid> projectIds, CancellationToken ct = default);

    Task<PagedResult<MarketplaceUnitCard>> SearchUnitsAsync(MarketplaceUnitFilter filter, CancellationToken ct = default);
    Task<MarketplaceUnitDetail?> GetUnitDetailAsync(Guid unitId, CancellationToken ct = default);
    Task<IReadOnlyList<MarketplaceUnitCard>> GetUnitsByIdsAsync(IReadOnlyCollection<Guid> unitIds, CancellationToken ct = default);
    Task<MarketplaceUnitShareCard?> GetUnitShareCardAsync(Guid unitId, CancellationToken ct = default);

    Task<bool> IsProjectVisibleAsync(Guid projectId, CancellationToken ct = default);
    Task<bool> IsUnitVisibleForSavingAsync(Guid unitId, CancellationToken ct = default);

    Task<PagedResult<MarketplaceDeveloperCard>> ListDevelopersAsync(string? search, int page, int pageSize, CancellationToken ct = default);
    Task<MarketplaceDeveloperProfile?> GetDeveloperProfileAsync(Guid developerId, CancellationToken ct = default);

    Task<PagedResult<MarketplaceFeedPost>> ListFeedPostsAsync(MarketplaceFeedFilter filter, CancellationToken ct = default);
    Task<PagedResult<MarketplaceOfferItem>> ListActiveOffersAsync(Guid? developerId, Guid? projectId, int page, int pageSize, CancellationToken ct = default);

    Task<bool> DeveloperOwnsPostAsync(Guid developerTenantId, Guid postId, CancellationToken ct = default);
    Task<SponsorableProjectInfo?> GetSponsorableProjectInfoAsync(Guid projectId, CancellationToken ct = default);
    Task<bool> IsPublishedPublicPostAsync(Guid postId, CancellationToken ct = default);
}

using Platform.Shared.Abstractions;
using Platform.Shared.Primitives;

namespace Platform.Shared.Pricing;

public sealed record PlanPriceResponse(
    string PlanCode,
    string Audience,
    string DisplayNameEn,
    string DisplayNameAr,
    decimal Amount,
    decimal? RegularAmount,
    string Currency,
    bool StartsAt,
    bool IsHighlighted,
    bool IsFallbackPrice);

public sealed record RegionalPricingResponse(
    string DetectedCountryCode,
    string ResolvedCountryCode,
    string Currency,
    bool IsFallbackToDefault,
    IReadOnlyList<PlanPriceResponse> Plans);

public sealed record AdminPlanPriceResponse(
    Guid Id,
    Guid PlanId,
    string PlanCode,
    string CountryCode,
    string Currency,
    decimal Amount,
    decimal? RegularAmount,
    bool IsActive,
    DateTime UpdatedAtUtc);

public sealed record UpsertPlanPriceRequest(
    string Currency,
    decimal Amount,
    decimal? RegularAmount,
    bool IsActive);

public sealed record CheckoutQuoteRequest(
    string PlanCode,
    string? PaymentBillingCountryCode);

public sealed record CheckoutQuoteResponse(
    string PlanCode,
    string Audience,
    string AuthoritativeCountryCode,
    string ResolvedPriceCountryCode,
    string Currency,
    decimal Amount,
    decimal? RegularAmount,
    bool StartsAt,
    string PricingSource);

public interface IPricingService
{
    Task<RegionalPricingResponse> GetCatalogForCurrentLocationAsync(
        CompanyType? audience,
        CancellationToken cancellationToken = default);

    Task<Result<CheckoutQuoteResponse>> GetAuthoritativeCheckoutQuoteAsync(
        CheckoutQuoteRequest request,
        CancellationToken cancellationToken = default);

    Task<PagedResult<AdminPlanPriceResponse>> ListAdminPricesAsync(
        string? planCode,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);

    Task<Result<AdminPlanPriceResponse>> UpsertPlanPriceAsync(
        string planCode,
        string countryCode,
        UpsertPlanPriceRequest request,
        CancellationToken cancellationToken = default);
}

using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Hosting;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Pricing;

namespace Platform.Modules.Billing.Application;

public interface IGeoRegionResolver
{
    Task<ResolvedGeoRegion> ResolveForPricingDisplayAsync(string? previewRegion = null, CancellationToken ct = default);
    Task<ResolvedGeoRegion?> ResolveAuthoritativeForTenantCheckoutAsync(CancellationToken ct = default);
}

public interface IBillingPricingService
{
    Task<BillingRegionalCatalogDto> GetRegionalCatalogAsync(string? previewRegion = null, CancellationToken ct = default);
}

public sealed class GeoRegionResolver(
    ITenantContext tenantContext,
    ICompanyDirectory companyDirectory,
    IUserLocationContext locationContext,
    IHostEnvironment environment) : IGeoRegionResolver
{
    public async Task<ResolvedGeoRegion> ResolveForPricingDisplayAsync(string? previewRegion = null, CancellationToken ct = default)
    {
        // Priority 1: Authenticated company with KYC-verified CountryCode -> LOCK pricing (anti-VPN geo-arbitrage!)
        if (tenantContext.IsAuthenticated && tenantContext.TenantId.HasValue && tenantContext.ActorType == ActorType.CompanyEmployee)
        {
            var kycCountry = await companyDirectory.GetCountryCodeAsync(tenantContext.TenantId.Value, ct);
            if (!string.IsNullOrWhiteSpace(kycCountry))
            {
                var region = BillingRegions.NormalizeToSupportedRegion(kycCountry);
                var (currency, symbol) = BillingRegions.CurrencyFor(region);
                return new ResolvedGeoRegion(region, currency, symbol, IsGeoLocked: true, ResolutionSource: "KycCompanyCountry");
            }
        }

        // Optional QA preview override STRICTLY in Development or for PlatformAdmin — NEVER used during checkout!
        if (!string.IsNullOrWhiteSpace(previewRegion)
            && (environment.IsDevelopment() || tenantContext.ActorType == ActorType.PlatformAdmin))
        {
            var region = BillingRegions.NormalizeToSupportedRegion(previewRegion);
            var (currency, symbol) = BillingRegions.CurrencyFor(region);
            return new ResolvedGeoRegion(region, currency, symbol, IsGeoLocked: false, ResolutionSource: "PreviewRegion");
        }

        // Priority 2: Server-side Geo-IP / trusted CDN headers (CF-IPCountry, X-Vercel-IP-Country, X-Country-Code)
        var detected = locationContext.CountryCode;
        var resolvedRegion = BillingRegions.NormalizeToSupportedRegion(detected);
        var (curr, sym) = BillingRegions.CurrencyFor(resolvedRegion);
        var source = resolvedRegion == BillingRegions.International
            ? "InternationalUsdFallback"
            : locationContext.Source.ToString();

        return new ResolvedGeoRegion(resolvedRegion, curr, sym, IsGeoLocked: false, ResolutionSource: source);
    }

    public async Task<ResolvedGeoRegion?> ResolveAuthoritativeForTenantCheckoutAsync(CancellationToken ct = default)
    {
        if (!tenantContext.IsAuthenticated || !tenantContext.TenantId.HasValue || tenantContext.ActorType != ActorType.CompanyEmployee)
        {
            return null;
        }

        // Checkout ALWAYS resolves strictly from the company's KYC-verified CountryCode (ignores IP & previewRegion!).
        var kycCountry = await companyDirectory.GetCountryCodeAsync(tenantContext.TenantId.Value, ct);
        if (string.IsNullOrWhiteSpace(kycCountry))
        {
            return null;
        }

        var region = BillingRegions.NormalizeToSupportedRegion(kycCountry);
        var (currency, symbol) = BillingRegions.CurrencyFor(region);
        return new ResolvedGeoRegion(region, currency, symbol, IsGeoLocked: true, ResolutionSource: "KycCompanyCountry");
    }
}

public sealed class BillingPricingService(
    BillingDbContext db,
    IGeoRegionResolver regionResolver,
    IMemoryCache cache) : IBillingPricingService
{
    /// <summary>Short, because other servers show a changed price only after it.</summary>
    private static readonly TimeSpan CacheTtl = TimeSpan.FromMinutes(2);

    internal static string CacheKeyOf(string regionCode) => $"pricing:v1:{regionCode}";

    public async Task<BillingRegionalCatalogDto> GetRegionalCatalogAsync(string? previewRegion = null, CancellationToken ct = default)
    {
        var resolved = await regionResolver.ResolveForPricingDisplayAsync(previewRegion, ct);
        var cacheKey = CacheKeyOf(resolved.RegionCode);

        var items = await cache.GetOrCreateAsync(cacheKey, async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = CacheTtl;

            var rows = await db.RegionalPlanPrices.AsNoTracking()
                .Where(rp => rp.IsActive && rp.Plan.IsActive && rp.RegionCode == resolved.RegionCode)
                .OrderBy(rp => rp.Plan.AudienceType)
                .ThenBy(rp => rp.Plan.SortOrder)
                .Select(rp => new
                {
                    rp.Plan.PlanCode,
                    rp.Plan.AudienceType,
                    rp.Plan.NameEn,
                    rp.Plan.NameAr,
                    rp.Plan.DescriptionEn,
                    rp.Plan.DescriptionAr,
                    rp.Plan.IncludedSeats,
                    rp.Plan.IncludedSeatsEgypt,
                    rp.Plan.StartsAt,
                    rp.Plan.IsHighlighted,
                    rp.Plan.GrantsPlatformVip,
                    rp.Plan.FeaturesJson,
                    rp.RegionCode,
                    rp.CurrencyCode,
                    rp.DisplayOriginalAmount,
                    rp.ActualAmount,
                    rp.MarketingDiscountBadge
                })
                .ToListAsync(ct);

            return rows.Select(r =>
            {
                string[] features;
                try
                {
                    features = JsonSerializer.Deserialize<string[]>(r.FeaturesJson) ?? [];
                }
                catch
                {
                    features = [];
                }

                var seats = string.Equals(r.RegionCode, BillingRegions.Egypt, StringComparison.OrdinalIgnoreCase) && r.IncludedSeatsEgypt.HasValue
                    ? r.IncludedSeatsEgypt.Value
                    : r.IncludedSeats;

                return new RegionalPlanItemDto(
                    r.PlanCode,
                    r.AudienceType,
                    r.NameEn,
                    r.NameAr,
                    r.DescriptionEn,
                    r.DescriptionAr,
                    seats,
                    r.StartsAt,
                    r.IsHighlighted,
                    r.GrantsPlatformVip,
                    features,
                    r.RegionCode,
                    r.CurrencyCode,
                    r.DisplayOriginalAmount,
                    r.ActualAmount,
                    r.MarketingDiscountBadge);
            }).ToList();
        }) ?? [];

        return new BillingRegionalCatalogDto(
            resolved.RegionCode,
            resolved.CurrencyCode,
            resolved.CurrencySymbol,
            resolved.IsGeoLocked,
            resolved.ResolutionSource,
            DeveloperPlans: items.Where(x => x.AudienceType == BillingAudienceType.Developer).ToList(),
            BrokeragePlans: items.Where(x => x.AudienceType == BillingAudienceType.Brokerage).ToList(),
            AddOns: items.Where(x => x.AudienceType == BillingAudienceType.AddOn).ToList(),
            LaunchBoosts: items.Where(x => x.AudienceType == BillingAudienceType.LaunchBoost).ToList());
    }
}

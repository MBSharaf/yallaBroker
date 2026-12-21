using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Pricing.Domain;
using Platform.Infrastructure.Pricing.GeoIp;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Pricing;
using Platform.Shared.Primitives;

namespace Platform.Infrastructure.Pricing.Services;

public sealed class PricingService(
    PlatformDbContext db,
    IUserLocationContext locationContext,
    ICompanyDirectory companyDirectory,
    ITenantContext tenantContext,
    IAuditWriter auditWriter,
    IDateTimeProvider clock,
    IMemoryCache memoryCache,
    PricingCacheVersion cacheVersion,
    IOptions<GeoIpOptions> optionsAccessor,
    ILogger<PricingService> logger) : IPricingService
{
    private sealed record PlanPriceProjection(
        string PlanCode,
        CompanyType Audience,
        string DisplayNameEn,
        string DisplayNameAr,
        bool StartsAt,
        bool IsHighlighted,
        int DisplayOrder,
        string CountryCode,
        string Currency,
        decimal Amount,
        decimal? RegularAmount);

    public async Task<RegionalPricingResponse> GetCatalogForCurrentLocationAsync(
        CompanyType? audience,
        CancellationToken cancellationToken = default)
    {
        var detectedCountry = CountryCodeNormalizer.NormalizeOrDefault(locationContext.CountryCode);
        var audienceKey = audience?.ToString() ?? "All";
        var cacheKey = $"pricing:catalog:v{cacheVersion.Current}:{detectedCountry}:{audienceKey}";

        if (memoryCache.TryGetValue(cacheKey, out RegionalPricingResponse? cached) && cached is not null)
        {
            return cached;
        }

        var response = await LoadRegionalCatalogAsync(detectedCountry, audience, cancellationToken);
        var cacheMinutes = Math.Max(1, optionsAccessor.Value.PricingCatalogCacheMinutes);

        memoryCache.Set(
            cacheKey,
            response,
            new MemoryCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(cacheMinutes),
                SlidingExpiration = TimeSpan.FromMinutes(Math.Min(10, cacheMinutes))
            });

        return response;
    }

    /// <summary>
    /// Security-critical checkout quote resolver.
    /// Deliberately ignores Geo-IP / CDN headers to prevent VPN pricing arbitrage and resolves
    /// pricing strictly from the authenticated company's verified registered country (cross-checked
    /// against the payment gateway billing country when provided).
    /// </summary>
    public async Task<Result<CheckoutQuoteResponse>> GetAuthoritativeCheckoutQuoteAsync(
        CheckoutQuoteRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!tenantContext.IsAuthenticated || !tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("COMPANY_CONTEXT_REQUIRED", "An authenticated company account is required to lock checkout pricing.");
        }

        var registeredCountryRaw = await companyDirectory.GetCountryCodeAsync(tenantContext.TenantId.Value, cancellationToken);
        if (string.IsNullOrWhiteSpace(registeredCountryRaw))
        {
            return Error.Forbidden("COMPANY_NOT_APPROVED", "Only approved companies may generate checkout quotes.");
        }

        var authoritativeCountry = CountryCodeNormalizer.NormalizeOrDefault(registeredCountryRaw);
        var pricingSource = PricingSources.RegisteredCompanyCountry;

        if (!string.IsNullOrWhiteSpace(request.PaymentBillingCountryCode))
        {
            var paymentCountry = CountryCodeNormalizer.TryNormalize(request.PaymentBillingCountryCode, allowDefault: false);
            if (paymentCountry is null)
            {
                return Error.Validation("INVALID_BILLING_COUNTRY", "Payment billing country must be a valid 2-letter ISO country code.");
            }

            if (!string.Equals(paymentCountry, authoritativeCountry, StringComparison.OrdinalIgnoreCase))
            {
                logger.LogWarning(
                    "Checkout billing country mismatch blocked for tenant {TenantId}: registered {RegisteredCountry}, payment {PaymentCountry}",
                    tenantContext.TenantId.Value,
                    authoritativeCountry,
                    paymentCountry);

                return Error.Conflict(
                    "BILLING_COUNTRY_MISMATCH",
                    "Payment billing country does not match your company's verified registration country.");
            }

            pricingSource = PricingSources.VerifiedCompanyAndPaymentCountry;
        }

        var normalizedPlanCode = request.PlanCode.Trim().ToLowerInvariant();
        var candidateCountries = authoritativeCountry == PricingConstants.DefaultCountryCode
            ? new[] { PricingConstants.DefaultCountryCode }
            : new[] { authoritativeCountry, PricingConstants.DefaultCountryCode };

        var candidates = await db.PlanPrices
            .AsNoTracking()
            .Where(pp => pp.IsActive
                && pp.Plan.IsActive
                && pp.Plan.Code == normalizedPlanCode
                && candidateCountries.Contains(pp.CountryCode))
            .Select(pp => new PlanPriceProjection(
                pp.Plan.Code,
                pp.Plan.Audience,
                pp.Plan.DisplayNameEn,
                pp.Plan.DisplayNameAr,
                pp.Plan.StartsAt,
                pp.Plan.IsHighlighted,
                pp.Plan.DisplayOrder,
                pp.CountryCode,
                pp.Currency,
                pp.Amount,
                pp.RegularAmount))
            .ToListAsync(cancellationToken);

        var selected = SelectPriceForCountry(candidates, authoritativeCountry);
        if (selected is null)
        {
            return Error.NotFound("PLAN_PRICE_NOT_FOUND", $"No active price found for plan '{normalizedPlanCode}'.");
        }

        if (selected.Audience != tenantContext.CompanyType)
        {
            return Error.Validation("PLAN_AUDIENCE_MISMATCH", "The requested subscription plan does not apply to your company type.");
        }

        return new CheckoutQuoteResponse(
            selected.PlanCode,
            selected.Audience.ToString().ToLowerInvariant(),
            authoritativeCountry,
            selected.CountryCode,
            selected.Currency,
            selected.Amount,
            selected.RegularAmount,
            selected.StartsAt,
            pricingSource);
    }

    public async Task<PagedResult<AdminPlanPriceResponse>> ListAdminPricesAsync(
        string? planCode,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, PricingConstants.MaxAdminPageSize);

        var query = db.PlanPrices.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(planCode))
        {
            var normalized = planCode.Trim().ToLowerInvariant();
            query = query.Where(pp => pp.Plan.Code == normalized);
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderBy(pp => pp.Plan.Audience)
            .ThenBy(pp => pp.Plan.DisplayOrder)
            .ThenBy(pp => pp.CountryCode)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(pp => new AdminPlanPriceResponse(
                pp.Id,
                pp.PlanId,
                pp.Plan.Code,
                pp.CountryCode,
                pp.Currency,
                pp.Amount,
                pp.RegularAmount,
                pp.IsActive,
                pp.UpdatedAtUtc))
            .ToListAsync(cancellationToken);

        return new PagedResult<AdminPlanPriceResponse>(items, totalCount, page, pageSize);
    }

    public async Task<Result<AdminPlanPriceResponse>> UpsertPlanPriceAsync(
        string planCode,
        string countryCode,
        UpsertPlanPriceRequest request,
        CancellationToken cancellationToken = default)
    {
        var normalizedPlanCode = planCode.Trim().ToLowerInvariant();
        var normalizedCountry = CountryCodeNormalizer.TryNormalize(countryCode, allowDefault: true);
        if (normalizedCountry is null)
        {
            return Error.Validation("INVALID_COUNTRY_CODE", "CountryCode must be a 2-letter ISO code or DEFAULT.");
        }

        var plan = await db.SubscriptionPlans
            .AsNoTracking()
            .Where(p => p.Code == normalizedPlanCode)
            .Select(p => new { p.Id, p.Code })
            .FirstOrDefaultAsync(cancellationToken);

        if (plan is null)
        {
            return Error.NotFound("PLAN_NOT_FOUND", $"Subscription plan '{normalizedPlanCode}' was not found.");
        }

        var now = clock.UtcNow;
        var existing = await db.PlanPrices
            .FirstOrDefaultAsync(pp => pp.PlanId == plan.Id && pp.CountryCode == normalizedCountry, cancellationToken);

        string? oldValues = null;
        PlanPrice entity;

        if (existing is null)
        {
            entity = PlanPrice.Create(plan.Id, normalizedCountry, request.Currency, request.Amount, request.RegularAmount, request.IsActive, now);
            db.PlanPrices.Add(entity);
        }
        else
        {
            oldValues = AuditJson.Serialize(new
            {
                existing.Currency,
                existing.Amount,
                existing.RegularAmount,
                existing.IsActive
            });
            existing.Update(request.Currency, request.Amount, request.RegularAmount, request.IsActive, now);
            entity = existing;
        }

        await db.SaveChangesAsync(cancellationToken);
        cacheVersion.Invalidate();

        await auditWriter.WriteAsync(
            new AuditEntry(
                Action: existing is null ? "PlanPrice.Created" : "PlanPrice.Updated",
                EntityType: nameof(PlanPrice),
                EntityId: entity.Id.ToString(),
                PreviousValuesJson: oldValues,
                NewValuesJson: AuditJson.Serialize(new
                {
                    plan.Code,
                    entity.CountryCode,
                    entity.Currency,
                    entity.Amount,
                    entity.RegularAmount,
                    entity.IsActive
                })),
            cancellationToken);

        logger.LogInformation(
            "Updated plan price for {PlanCode} in {CountryCode} ({Currency} {Amount}, Active={IsActive}); pricing cache invalidated.",
            plan.Code,
            entity.CountryCode,
            entity.Currency,
            entity.Amount,
            entity.IsActive);

        return new AdminPlanPriceResponse(
            entity.Id,
            entity.PlanId,
            plan.Code,
            entity.CountryCode,
            entity.Currency,
            entity.Amount,
            entity.RegularAmount,
            entity.IsActive,
            entity.UpdatedAtUtc);
    }

    private async Task<RegionalPricingResponse> LoadRegionalCatalogAsync(
        string detectedCountry,
        CompanyType? audience,
        CancellationToken cancellationToken)
    {
        var candidateCountries = detectedCountry == PricingConstants.DefaultCountryCode
            ? new[] { PricingConstants.DefaultCountryCode }
            : new[] { detectedCountry, PricingConstants.DefaultCountryCode };

        var rows = await db.PlanPrices
            .AsNoTracking()
            .Where(pp => pp.IsActive
                && pp.Plan.IsActive
                && candidateCountries.Contains(pp.CountryCode)
                && (!audience.HasValue || pp.Plan.Audience == audience.Value))
            .OrderBy(pp => pp.Plan.Audience)
            .ThenBy(pp => pp.Plan.DisplayOrder)
            .Select(pp => new PlanPriceProjection(
                pp.Plan.Code,
                pp.Plan.Audience,
                pp.Plan.DisplayNameEn,
                pp.Plan.DisplayNameAr,
                pp.Plan.StartsAt,
                pp.Plan.IsHighlighted,
                pp.Plan.DisplayOrder,
                pp.CountryCode,
                pp.Currency,
                pp.Amount,
                pp.RegularAmount))
            .ToListAsync(cancellationToken);

        var resolvedPlans = rows
            .GroupBy(r => r.PlanCode, StringComparer.OrdinalIgnoreCase)
            .Select(group => SelectPriceForCountry(group, detectedCountry))
            .Where(item => item is not null)
            .OrderBy(item => item!.Audience)
            .ThenBy(item => item!.DisplayOrder)
            .Select(item => new PlanPriceResponse(
                item!.PlanCode,
                item.Audience.ToString().ToLowerInvariant(),
                item.DisplayNameEn,
                item.DisplayNameAr,
                item.Amount,
                item.RegularAmount,
                item.Currency,
                item.StartsAt,
                item.IsHighlighted,
                IsFallbackPrice: !string.Equals(item.CountryCode, detectedCountry, StringComparison.OrdinalIgnoreCase)
                    || detectedCountry == PricingConstants.DefaultCountryCode))
            .ToList();

        var hasExactRegionalMatch = detectedCountry != PricingConstants.DefaultCountryCode
            && resolvedPlans.Any(p => !p.IsFallbackPrice);
        var resolvedCountry = hasExactRegionalMatch ? detectedCountry : PricingConstants.DefaultCountryCode;
        var primaryCurrency = resolvedPlans.FirstOrDefault()?.Currency ?? PricingConstants.DefaultCurrency;

        return new RegionalPricingResponse(
            DetectedCountryCode: detectedCountry,
            ResolvedCountryCode: resolvedCountry,
            Currency: primaryCurrency,
            IsFallbackToDefault: !hasExactRegionalMatch,
            Plans: resolvedPlans);
    }

    private static PlanPriceProjection? SelectPriceForCountry(
        IEnumerable<PlanPriceProjection> candidates,
        string preferredCountry)
    {
        PlanPriceProjection? fallback = null;
        foreach (var candidate in candidates)
        {
            if (string.Equals(candidate.CountryCode, preferredCountry, StringComparison.OrdinalIgnoreCase))
            {
                return candidate;
            }

            if (string.Equals(candidate.CountryCode, PricingConstants.DefaultCountryCode, StringComparison.OrdinalIgnoreCase))
            {
                fallback = candidate;
            }
        }

        return fallback;
    }
}

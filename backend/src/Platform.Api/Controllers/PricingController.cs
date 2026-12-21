using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Platform.Infrastructure.Http;
using Platform.Shared.Abstractions;
using Platform.Shared.Pricing;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Api.Controllers;

[ApiController]
[Route("api/v1/pricing")]
[EnableRateLimiting(RateLimitPolicies.Default)]
public sealed class PricingController(
    IPricingService pricingService,
    IValidator<CheckoutQuoteRequest> checkoutQuoteValidator,
    IValidator<UpsertPlanPriceRequest> upsertPlanPriceValidator) : ControllerBase
{
    [HttpGet("plans")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(RegionalPricingResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<RegionalPricingResponse>> GetPlansAsync(
        [FromQuery] string? audience,
        CancellationToken cancellationToken)
    {
        if (!TryParseAudience(audience, out var parsedAudience))
        {
            return Error.Validation("INVALID_AUDIENCE", "Audience must be 'developer' or 'brokerage'.")
                .ToActionProblemResult(HttpContext);
        }

        Response.Headers.Append("Vary", PlatformHeaderNames.CloudflareCountry);
        var catalog = await pricingService.GetCatalogForCurrentLocationAsync(parsedAudience, cancellationToken);
        return Ok(catalog);
    }

    [HttpPost("checkout-quote")]
    [Authorize]
    [ProducesResponseType(typeof(CheckoutQuoteResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CheckoutQuoteResponse>> QuoteCheckoutAsync(
        [FromBody] CheckoutQuoteRequest request,
        CancellationToken cancellationToken)
    {
        var validationError = await ValidateAsync(checkoutQuoteValidator, request, cancellationToken);
        if (validationError is not null)
        {
            return validationError.ToActionProblemResult(HttpContext);
        }

        var result = await pricingService.GetAuthoritativeCheckoutQuoteAsync(request, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : result.Error.ToActionProblemResult(HttpContext);
    }

    [HttpGet("admin/plans")]
    [Authorize(Policy = "perm:" + PlatformPermissions.PlatformAdmin.SettingsManage)]
    [ProducesResponseType(typeof(PagedResult<AdminPlanPriceResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<AdminPlanPriceResponse>>> ListAdminPricesAsync(
        [FromQuery] string? planCode,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default)
    {
        var prices = await pricingService.ListAdminPricesAsync(planCode, page, pageSize, cancellationToken);
        return Ok(prices);
    }

    [HttpPut("admin/plans/{planCode}/prices/{countryCode}")]
    [Authorize(Policy = "perm:" + PlatformPermissions.PlatformAdmin.SettingsManage)]
    [ProducesResponseType(typeof(AdminPlanPriceResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AdminPlanPriceResponse>> UpsertPlanPriceAsync(
        [FromRoute] string planCode,
        [FromRoute] string countryCode,
        [FromBody] UpsertPlanPriceRequest request,
        CancellationToken cancellationToken)
    {
        var validationError = await ValidateAsync(upsertPlanPriceValidator, request, cancellationToken);
        if (validationError is not null)
        {
            return validationError.ToActionProblemResult(HttpContext);
        }

        var result = await pricingService.UpsertPlanPriceAsync(planCode, countryCode, request, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : result.Error.ToActionProblemResult(HttpContext);
    }

    private static bool TryParseAudience(string? raw, out CompanyType? audience)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            audience = null;
            return true;
        }

        if (raw.Equals("developer", StringComparison.OrdinalIgnoreCase))
        {
            audience = CompanyType.Developer;
            return true;
        }

        if (raw.Equals("brokerage", StringComparison.OrdinalIgnoreCase))
        {
            audience = CompanyType.Brokerage;
            return true;
        }

        audience = null;
        return false;
    }

    private static async Task<Error?> ValidateAsync<T>(
        IValidator<T> validator,
        T model,
        CancellationToken cancellationToken)
    {
        var validation = await validator.ValidateAsync(model, cancellationToken);
        if (validation.IsValid)
        {
            return null;
        }

        var errors = validation.Errors
            .GroupBy(e => e.PropertyName.TrimStart('.'))
            .ToDictionary(g => g.Key, g => g.Select(e => e.ErrorMessage).Distinct().ToArray());

        return Error.Validation("VALIDATION_FAILED", "One or more validation errors occurred.", errors);
    }
}

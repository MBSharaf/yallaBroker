using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Modules.Identity.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;

namespace Platform.Modules.Identity.Endpoints;

internal static class OnboardingEndpoints
{
    public static RouteGroupBuilder MapOnboardingEndpoints(this RouteGroupBuilder group)
    {
        var onboarding = group.MapGroup("/onboarding").WithTags("Company Onboarding");

        onboarding.MapGet("/document-requirements", async (
            string? country,
            CompanyType companyType,
            IOnboardingService onboardingService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await onboardingService.GetDocumentRequirementsAsync(country ?? "EG", companyType, cancellationToken);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .AllowAnonymous()
        .WithName("GetVerificationDocumentRequirements");

        onboarding.MapPost("/companies/register", async (
            RegisterCompanyRequest request,
            IValidator<RegisterCompanyRequest> validator,
            IOnboardingService onboardingService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            var result = await onboardingService.RegisterCompanyAsync(request, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.Created($"/api/v1/onboarding/companies/{result.Value!.Response.CompanyId}", result.Value.Response)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("RegisterCompany");

        onboarding.MapPost("/companies/{companyId:guid}/documents/presign", async (
            Guid companyId,
            PresignDocumentRequest request,
            IValidator<PresignDocumentRequest> validator,
            IOnboardingService onboardingService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            if (!tenantContext.TenantId.HasValue)
            {
                return Results.Forbid();
            }

            var result = await onboardingService.CreateDocumentPresignAsync(companyId, tenantContext.TenantId.Value, request, cancellationToken);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(IdentityAuthPolicies.CompanyUserOnly)
        .WithName("PresignVerificationDocumentUpload");

        onboarding.MapPost("/companies/{companyId:guid}/documents", async (
            Guid companyId,
            AttachDocumentRequest request,
            IValidator<AttachDocumentRequest> validator,
            IOnboardingService onboardingService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            if (!tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
            {
                return Results.Forbid();
            }

            var result = await onboardingService.AttachDocumentAsync(
                companyId,
                tenantContext.TenantId.Value,
                tenantContext.UserId.Value,
                request,
                EndpointHelpers.GetClientIp(httpContext),
                cancellationToken);

            return result.IsSuccess
                ? Results.Created($"/api/v1/onboarding/companies/{companyId}/documents/{result.Value!.Id}", result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(IdentityAuthPolicies.CompanyUserOnly)
        .WithName("AttachVerificationDocument");

        onboarding.MapGet("/companies/me/status", async (
            IOnboardingService onboardingService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.TenantId.HasValue)
            {
                return Results.Forbid();
            }

            var result = await onboardingService.GetMyStatusAsync(tenantContext.TenantId.Value, cancellationToken);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(IdentityAuthPolicies.CompanyUserOnly)
        .WithName("GetMyOnboardingStatus");

        onboarding.MapPut("/companies/me/resubmit", async (
            ResubmitCompanyRequest request,
            IValidator<ResubmitCompanyRequest> validator,
            IOnboardingService onboardingService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            if (!tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
            {
                return Results.Forbid();
            }

            var result = await onboardingService.ResubmitCompanyAsync(
                tenantContext.TenantId.Value,
                tenantContext.UserId.Value,
                request,
                EndpointHelpers.GetClientIp(httpContext),
                cancellationToken);

            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(IdentityAuthPolicies.CompanyUserOnly)
        .WithName("ResubmitRejectedCompany");

        return group;
    }
}

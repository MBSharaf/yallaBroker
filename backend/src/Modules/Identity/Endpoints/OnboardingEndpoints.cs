using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Infrastructure.Http;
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
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await onboardingService.GetDocumentRequirementsAsync(country ?? "EG", companyType, cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .AllowAnonymous()
        .WithName("GetVerificationDocumentRequirements");

        onboarding.MapPost("/companies/register", async (
            RegisterCompanyRequest request,
            IOnboardingService onboardingService,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await onboardingService.RegisterCompanyAsync(request, httpContext.GetClientIp(), cancellationToken);
            return result.IsSuccess
                ? Results.Created($"/api/v1/onboarding/companies/{result.Value!.Response.CompanyId}", result.Value.Response)
                : result.Error.ToProblemResult(httpContext);
        })
        .ValidateRequest<RegisterCompanyRequest>()
        .AllowAnonymous()
        .RequireRateLimiting(RateLimitPolicies.Credentials)
        .WithName("RegisterCompany");

        onboarding.MapPost("/companies/{companyId:guid}/documents/presign", async (
            Guid companyId,
            PresignDocumentRequest request,
            IOnboardingService onboardingService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.TenantId.HasValue)
            {
                return Results.Forbid();
            }

            var result = await onboardingService.CreateDocumentPresignAsync(companyId, tenantContext.TenantId.Value, request, cancellationToken);
            return result.ToHttpResult(httpContext);
        })
        .ValidateRequest<PresignDocumentRequest>()
        .RequireAuthorization(IdentityAuthPolicies.CompanyUserOnly)
        .WithName("PresignVerificationDocumentUpload");

        onboarding.MapPost("/companies/{companyId:guid}/documents", async (
            Guid companyId,
            AttachDocumentRequest request,
            IOnboardingService onboardingService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
            {
                return Results.Forbid();
            }

            var result = await onboardingService.AttachDocumentAsync(
                companyId,
                tenantContext.TenantId.Value,
                tenantContext.UserId.Value,
                request,
                httpContext.GetClientIp(),
                cancellationToken);

            return result.ToCreatedResult(doc => $"/api/v1/onboarding/companies/{companyId}/documents/{doc.Id}", httpContext);
        })
        .ValidateRequest<AttachDocumentRequest>()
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
            return result.ToHttpResult(httpContext);
        })
        .RequireAuthorization(IdentityAuthPolicies.CompanyUserOnly)
        .WithName("GetMyOnboardingStatus");

        onboarding.MapPut("/companies/me/resubmit", async (
            ResubmitCompanyRequest request,
            IOnboardingService onboardingService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            if (!tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
            {
                return Results.Forbid();
            }

            var result = await onboardingService.ResubmitCompanyAsync(
                tenantContext.TenantId.Value,
                tenantContext.UserId.Value,
                request,
                httpContext.GetClientIp(),
                cancellationToken);

            return result.ToHttpResult(httpContext);
        })
        .ValidateRequest<ResubmitCompanyRequest>()
        .RequireAuthorization(IdentityAuthPolicies.CompanyUserOnly)
        .WithName("ResubmitRejectedCompany");

        return group;
    }
}

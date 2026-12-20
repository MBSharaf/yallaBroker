using FluentValidation;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Platform.Modules.Identity.Application;
using Platform.Modules.Identity.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;

namespace Platform.Modules.Identity.Endpoints;

internal static class AdminVerificationEndpoints
{
    public static RouteGroupBuilder MapAdminVerificationEndpoints(this RouteGroupBuilder group)
    {
        var admin = group.MapGroup("/admin")
            .RequireAuthorization(IdentityAuthPolicies.PlatformAdminOnly)
            .WithTags("Platform Admin — Company Verification Queue");

        admin.MapGet("/companies", async (
            CompanyStatus? status,
            CompanyType? companyType,
            string? search,
            int? page,
            int? pageSize,
            IVerificationAdminService adminService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await adminService.ListCompaniesAsync(status, companyType, search, page ?? 1, pageSize ?? 25, cancellationToken);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.CompaniesView))
        .WithName("AdminListCompanies");

        admin.MapGet("/companies/{companyId:guid}", async (
            Guid companyId,
            IVerificationAdminService adminService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await adminService.GetCompanyDetailAsync(
                companyId,
                tenantContext.UserId!.Value,
                EndpointHelpers.GetClientIp(httpContext),
                cancellationToken);

            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.CompaniesVerify))
        .WithName("AdminGetCompanyDetail");

        admin.MapPost("/companies/{companyId:guid}/under-review", async (
            Guid companyId,
            IVerificationAdminService adminService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await adminService.MarkUnderReviewAsync(companyId, tenantContext.UserId!.Value, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.CompaniesVerify))
        .WithName("AdminMarkCompanyUnderReview");

        admin.MapPost("/companies/{companyId:guid}/approve", async (
            Guid companyId,
            IVerificationAdminService adminService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await adminService.ApproveCompanyAsync(companyId, tenantContext.UserId!.Value, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.CompaniesApprove))
        .WithName("AdminApproveCompany");

        admin.MapPost("/companies/{companyId:guid}/reject", async (
            Guid companyId,
            RejectCompanyRequest request,
            IValidator<RejectCompanyRequest> validator,
            IVerificationAdminService adminService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            var result = await adminService.RejectCompanyAsync(companyId, tenantContext.UserId!.Value, request, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.CompaniesReject))
        .WithName("AdminRejectCompany");

        admin.MapPost("/companies/{companyId:guid}/suspend", async (
            Guid companyId,
            SuspendCompanyRequest request,
            IValidator<SuspendCompanyRequest> validator,
            IVerificationAdminService adminService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            var result = await adminService.SuspendCompanyAsync(companyId, tenantContext.UserId!.Value, request, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.CompaniesSuspend))
        .WithName("AdminSuspendCompany");

        admin.MapPost("/companies/{companyId:guid}/reactivate", async (
            Guid companyId,
            IVerificationAdminService adminService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await adminService.ReactivateCompanyAsync(companyId, tenantContext.UserId!.Value, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.CompaniesSuspend))
        .WithName("AdminReactivateCompany");

        admin.MapPatch("/companies/{companyId:guid}/platform-vip", async (
            Guid companyId,
            SetPlatformVipRequest request,
            IVerificationAdminService adminService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await adminService.SetPlatformVipAsync(companyId, tenantContext.UserId!.Value, request, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.NoContent()
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.CompaniesVipBadgeManage))
        .WithName("AdminSetCompanyPlatformVip");

        admin.MapGet("/verification-requirements", async (
            string? country,
            CompanyType? companyType,
            IVerificationAdminService adminService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var result = await adminService.ListRequirementsAsync(country, companyType, cancellationToken);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.CompaniesView))
        .WithName("AdminListVerificationRequirements");

        admin.MapPut("/verification-requirements", async (
            UpsertVerificationRequirementRequest request,
            IValidator<UpsertVerificationRequirementRequest> validator,
            IVerificationAdminService adminService,
            ITenantContext tenantContext,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var validationError = await EndpointHelpers.ValidateRequestAsync(request, validator, httpContext, tenantContext.CorrelationId, cancellationToken);
            if (validationError is not null)
            {
                return validationError;
            }

            var result = await adminService.UpsertRequirementAsync(tenantContext.UserId!.Value, request, EndpointHelpers.GetClientIp(httpContext), cancellationToken);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : result.Error.ToIdentityProblemResult(httpContext, tenantContext.CorrelationId);
        })
        .RequireAuthorization(PlatformPermissions.PolicyNameFor(PlatformPermissions.PlatformAdmin.VerificationDocsManage))
        .WithName("AdminUpsertVerificationRequirement");

        return group;
    }
}

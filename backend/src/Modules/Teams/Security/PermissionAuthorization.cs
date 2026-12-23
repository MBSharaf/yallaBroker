using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Options;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;

namespace Platform.Modules.Teams.Security;

public sealed record PermissionRequirement(string PermissionKey) : IAuthorizationRequirement;

public sealed class PermissionAuthorizationHandler(
    ITenantContext tenantContext,
    IPermissionEvaluator permissionEvaluator) : AuthorizationHandler<PermissionRequirement>
{
    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        PermissionRequirement requirement)
    {
        if (!tenantContext.IsAuthenticated || !tenantContext.UserId.HasValue)
        {
            return;
        }

        // For company permissions, company MUST be Approved (Pending/Rejected/Suspended blocked!)
        if (!requirement.PermissionKey.StartsWith("platform.", StringComparison.OrdinalIgnoreCase))
        {
            if (tenantContext.ActorType != ActorType.CompanyEmployee)
            {
                return;
            }

            var companyStatus = context.User.FindFirst(PlatformClaimTypes.CompanyStatus)?.Value;
            if (!string.Equals(companyStatus, "Approved", StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
        }
        else if (context.User.HasClaim(claim => claim.Type == PlatformClaimTypes.AdminMfaMissing))
        {
            return;
        }

        var cancellationToken = context.Resource is HttpContext httpContext
            ? httpContext.RequestAborted
            : CancellationToken.None;

        var allowed = await permissionEvaluator.HasPermissionAsync(
            tenantContext.UserId.Value,
            tenantContext.TenantId,
            tenantContext.ActorType,
            tenantContext.CompanyType,
            requirement.PermissionKey,
            cancellationToken);

        if (allowed)
        {
            context.Succeed(requirement);
        }
    }
}

/// <summary>
/// Dynamically resolves `perm:<permission.key>` authorization policies for any module endpoint.
/// </summary>
public sealed class PermissionPolicyProvider(IOptions<AuthorizationOptions> options)
    : DefaultAuthorizationPolicyProvider(options)
{
    private const string Prefix = "perm:";

    public override async Task<AuthorizationPolicy?> GetPolicyAsync(string policyName)
    {
        if (policyName.StartsWith(Prefix, StringComparison.OrdinalIgnoreCase))
        {
            var permissionKey = policyName[Prefix.Length..];
            return new AuthorizationPolicyBuilder()
                .RequireAuthenticatedUser()
                .AddRequirements(new PermissionRequirement(permissionKey))
                .Build();
        }

        return await base.GetPolicyAsync(policyName);
    }
}

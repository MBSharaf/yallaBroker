using System.Security.Claims;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Serilog.Context;

namespace Platform.Api.Middleware;

/// <summary>
/// Resolves TenantContext EXCLUSIVELY from verified ClaimsPrincipal claims.
/// NEVER reads TenantId, CompanyType, or IsPlatformVip from request headers, query strings, or routes.
/// </summary>
public sealed class TenantContextMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, TenantContext tenantContext)
    {
        tenantContext.ResetToAnonymous();

        if (context.User.Identity?.IsAuthenticated == true)
        {
            var userIdRaw = context.User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? context.User.FindFirstValue("sub");
            var actorTypeRaw = context.User.FindFirstValue(PlatformClaimTypes.ActorType);
            var companyTypeRaw = context.User.FindFirstValue(PlatformClaimTypes.CompanyType);
            var tenantIdRaw = context.User.FindFirstValue(PlatformClaimTypes.TenantId);
            var isPlatformVipRaw = context.User.FindFirstValue(PlatformClaimTypes.IsPlatformVip);

            if (Guid.TryParse(userIdRaw, out var userId) &&
                Enum.TryParse<ActorType>(actorTypeRaw, ignoreCase: true, out var actorType))
            {
                Guid? tenantId = Guid.TryParse(tenantIdRaw, out var parsedTenant) ? parsedTenant : null;
                var companyType = Enum.TryParse<CompanyType>(companyTypeRaw, ignoreCase: true, out var parsedCompanyType)
                    ? parsedCompanyType
                    : CompanyType.Platform;
                var isPlatformVip = bool.TryParse(isPlatformVipRaw, out var parsedVip) && parsedVip;

                tenantContext.SetAuthenticatedContext(tenantId, companyType, isPlatformVip, userId, actorType);
            }
        }

        using (LogContext.PushProperty("TenantId", tenantContext.TenantId))
        using (LogContext.PushProperty("UserId", tenantContext.UserId))
        using (LogContext.PushProperty("ActorType", tenantContext.ActorType.ToString()))
        {
            await next(context);
        }
    }
}

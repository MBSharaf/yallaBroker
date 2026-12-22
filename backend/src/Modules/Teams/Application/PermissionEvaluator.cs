using Microsoft.EntityFrameworkCore;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;

namespace Platform.Modules.Teams.Application;

/// <summary>
/// Evaluates live Effective Permissions per DOC-05:
/// Effective(u) = (Union(RolePermissions) U GrantedOverrides) \ DeniedOverrides.
/// Enforces BR-06 Hard Commercial Neutrality Guard for Platform Admins and scope filtering per CompanyType.
/// </summary>
public sealed class PermissionEvaluator(
    TeamsDbContext db,
    IUserAccountBridge userAccounts,
    IPlatformAdminRolePermissionResolver? platformAdminRoles = null) : IPermissionEvaluator
{
    public async Task<EffectivePermissionSet?> GetEffectivePermissionsAsync(
        Guid userId,
        Guid? tenantId,
        ActorType actorType,
        CompanyType companyType,
        CancellationToken cancellationToken = default)
    {
        // Platform Administration path (strictly Platform scope only — NEVER commercial company permissions per BR-06)
        if (actorType == ActorType.PlatformAdmin)
        {
            var roleName = await userAccounts.GetPlatformRoleAsync(userId, cancellationToken);
            if (string.IsNullOrWhiteSpace(roleName))
            {
                return null;
            }

            IReadOnlySet<string>? dynamicPermissions = platformAdminRoles is not null
                ? await platformAdminRoles.ResolvePermissionsAsync(roleName, cancellationToken)
                : null;

            HashSet<string> safePlatformPermissions;
            if (dynamicPermissions is not null)
            {
                safePlatformPermissions = dynamicPermissions
                    .Where(key => PlatformPermissions.IsValidForCompanyType(key, CompanyType.Platform))
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);
            }
            else
            {
                var role = DefaultRoleTemplates.PlatformAdminRoles.FirstOrDefault(r => IsSameRole(r.Name, roleName));
                if (role is null)
                {
                    return null;
                }

                safePlatformPermissions = role.Permissions
                    .Where(key => PlatformPermissions.IsValidForCompanyType(key, CompanyType.Platform))
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);
            }

            return new EffectivePermissionSet(
                userId,
                TenantId: null,
                ActorType.PlatformAdmin,
                CompanyType.Platform,
                DataScope.Company,
                TeamId: null,
                IsCompanyOwner: false,
                Permissions: safePlatformPermissions);
        }

        if (actorType != ActorType.CompanyEmployee || !tenantId.HasValue)
        {
            return null;
        }

        var membership = await db.CompanyMemberships
            .AsNoTracking()
            .Where(m => m.TenantId == tenantId.Value && m.UserId == userId && m.Status == MembershipStatus.Active)
            .Select(m => new { m.Id, m.DataScope, m.TeamId, m.IsCompanyOwner })
            .FirstOrDefaultAsync(cancellationToken);

        if (membership is null)
        {
            return null;
        }

        var rolePermissionKeys = await db.MembershipRoles
            .AsNoTracking()
            .Where(mr => mr.MembershipId == membership.Id && mr.Role != null && !mr.Role.IsDeleted)
            .SelectMany(mr => mr.Role!.RolePermissions.Select(rp => rp.PermissionKey))
            .Distinct()
            .ToListAsync(cancellationToken);

        var overrides = await db.UserPermissionOverrides
            .AsNoTracking()
            .Where(o => o.MembershipId == membership.Id)
            .Select(o => new { o.PermissionKey, o.IsGranted })
            .ToListAsync(cancellationToken);

        var effective = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var permissionKey in rolePermissionKeys)
        {
            if (PlatformPermissions.IsValidForCompanyType(permissionKey, companyType))
            {
                effective.Add(permissionKey);
            }
        }

        // Owner roles saved before this key existed do not hold it, and somebody must be able to pay.
        if (membership.IsCompanyOwner)
        {
            effective.Add(PlatformPermissions.Billing.Manage);
        }

        // Apply individual grants (+), then explicit denies (-)
        foreach (var ov in overrides.Where(o => o.IsGranted))
        {
            if (PlatformPermissions.IsValidForCompanyType(ov.PermissionKey, companyType))
            {
                effective.Add(ov.PermissionKey);
            }
        }

        foreach (var ov in overrides.Where(o => !o.IsGranted))
        {
            effective.Remove(ov.PermissionKey);
        }

        return new EffectivePermissionSet(
            userId,
            tenantId.Value,
            ActorType.CompanyEmployee,
            companyType,
            membership.DataScope,
            membership.TeamId,
            membership.IsCompanyOwner,
            effective);
    }

    /// <summary>Accounts store the role with or without spaces: "Super Admin" or "SuperAdmin".</summary>
    private static bool IsSameRole(string templateName, string? storedName)
        => string.Equals(
            templateName.Replace(" ", string.Empty, StringComparison.Ordinal),
            storedName?.Replace(" ", string.Empty, StringComparison.Ordinal),
            StringComparison.OrdinalIgnoreCase);

    public async Task<bool> HasPermissionAsync(
        Guid userId,
        Guid? tenantId,
        ActorType actorType,
        CompanyType companyType,
        string permissionKey,
        CancellationToken cancellationToken = default)
    {
        // BR-06 Hard Commercial Neutrality Guard: Platform Admin NEVER holds company commercial permissions
        if (actorType == ActorType.PlatformAdmin &&
            !PlatformPermissions.IsValidForCompanyType(permissionKey, CompanyType.Platform))
        {
            return false;
        }

        var effective = await GetEffectivePermissionsAsync(userId, tenantId, actorType, companyType, cancellationToken);
        return effective is not null && effective.Has(permissionKey);
    }
}

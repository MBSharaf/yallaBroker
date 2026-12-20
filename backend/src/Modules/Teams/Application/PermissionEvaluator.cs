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
public sealed class PermissionEvaluator(TeamsDbContext db, IUserAccountBridge userAccounts) : IPermissionEvaluator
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
            var role = DefaultRoleTemplates.PlatformAdminRoles.FirstOrDefault(r => IsSameRole(r.Name, roleName));
            if (role is null)
            {
                return null;
            }

            return new EffectivePermissionSet(
                userId,
                TenantId: null,
                ActorType.PlatformAdmin,
                CompanyType.Platform,
                DataScope.Company,
                TeamId: null,
                IsCompanyOwner: false,
                Permissions: role.Permissions.ToHashSet(StringComparer.OrdinalIgnoreCase));
        }

        if (actorType != ActorType.CompanyEmployee || !tenantId.HasValue)
        {
            return null;
        }

        var membership = await db.CompanyMemberships
            .AsNoTracking()
            .Include(m => m.MembershipRoles)
                .ThenInclude(mr => mr.Role)
                    .ThenInclude(r => r!.RolePermissions)
            .Include(m => m.PermissionOverrides)
            .FirstOrDefaultAsync(
                m => m.TenantId == tenantId.Value && m.UserId == userId && m.Status == MembershipStatus.Active,
                cancellationToken);

        if (membership is null)
        {
            return null;
        }

        var effective = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        // Union of all assigned roles' permissions
        foreach (var mr in membership.MembershipRoles)
        {
            if (mr.Role is null || mr.Role.IsDeleted)
            {
                continue;
            }

            foreach (var rp in mr.Role.RolePermissions)
            {
                if (PlatformPermissions.IsValidForCompanyType(rp.PermissionKey, companyType))
                {
                    effective.Add(rp.PermissionKey);
                }
            }
        }

        // Apply individual grants (+), then explicit denies (-)
        foreach (var ov in membership.PermissionOverrides.Where(o => !o.IsDeleted && o.IsGranted))
        {
            if (PlatformPermissions.IsValidForCompanyType(ov.PermissionKey, companyType))
            {
                effective.Add(ov.PermissionKey);
            }
        }

        foreach (var ov in membership.PermissionOverrides.Where(o => !o.IsDeleted && !o.IsGranted))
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

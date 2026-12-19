using Microsoft.EntityFrameworkCore;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;

namespace Platform.Modules.Teams.Application;

/// <summary>
/// Provisions starter customizable roles (9 Developer or 7 Brokerage roles from DOC-05)
/// and the Company Owner's membership automatically when a new company registers.
/// </summary>
public sealed class CompanyWorkspaceProvisioner(
    TeamsDbContext db,
    TenantContext tenantContext,
    IDateTimeProvider clock) : ICompanyWorkspaceProvisioner
{
    public async Task ProvisionCompanyDefaultsAsync(
        Guid companyId,
        CompanyType companyType,
        Guid ownerUserId,
        string ownerFullName,
        string ownerEmail,
        string? ownerPhoneNumber,
        CancellationToken cancellationToken = default)
    {
        if (companyType is not (CompanyType.Developer or CompanyType.Brokerage))
        {
            return;
        }

        using (tenantContext.BeginTemporarySystemBypass())
        {
            var alreadyProvisioned = await db.CompanyMemberships
                .AnyAsync(m => m.TenantId == companyId && m.UserId == ownerUserId, cancellationToken);
            if (alreadyProvisioned)
            {
                return;
            }

            var utcNow = clock.UtcNow;
            var templates = DefaultRoleTemplates.GetForCompanyType(companyType);
            Role? ownerRole = null;

            foreach (var template in templates)
            {
                var role = Role.Create(
                    companyId,
                    companyType,
                    template.Name,
                    template.Description,
                    isSystemDefault: true,
                    isOwnerRole: template.IsOwnerRole);

                db.Roles.Add(role);

                foreach (var permKey in template.Permissions.Distinct(StringComparer.OrdinalIgnoreCase))
                {
                    db.RolePermissions.Add(RolePermission.Create(role.Id, companyId, permKey));
                }

                if (template.IsOwnerRole)
                {
                    ownerRole = role;
                }
            }

            var ownerMembership = CompanyMembership.Create(
                companyId,
                ownerUserId,
                ownerEmail,
                ownerFullName,
                ownerPhoneNumber,
                "Company Owner",
                teamId: null,
                DataScope.Company,
                isCompanyOwner: true,
                joinedAtUtc: utcNow);

            db.CompanyMemberships.Add(ownerMembership);

            if (ownerRole is not null)
            {
                db.MembershipRoles.Add(MembershipRole.Create(companyId, ownerMembership.Id, ownerRole.Id));
            }

            await db.SaveChangesAsync(cancellationToken);
        }
    }
}

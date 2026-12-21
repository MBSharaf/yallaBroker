using Microsoft.EntityFrameworkCore;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Teams.Application;

public sealed class CrmAudienceReader(
    TeamsDbContext db,
    TenantContext mutableTenantContext) : ICrmAudienceReader
{
    public async Task<IReadOnlyList<AudienceRecipient>> GetDeveloperLeadStaffAsync(
        Guid developerTenantId,
        CancellationToken ct = default)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var memberships = await db.CompanyMemberships.AsNoTracking().IgnoreQueryFilters()
                .Where(m => m.TenantId == developerTenantId && m.Status == MembershipStatus.Active && !m.IsDeleted)
                .Select(m => new
                {
                    m.UserId,
                    m.TenantId,
                    m.IsCompanyOwner,
                    RoleIds = m.MembershipRoles.Select(r => r.RoleId).ToList(),
                    Granted = m.PermissionOverrides.Where(o => o.IsGranted).Select(o => o.PermissionKey).ToList(),
                    Revoked = m.PermissionOverrides.Where(o => !o.IsGranted).Select(o => o.PermissionKey).ToList()
                })
                .ToListAsync(ct);

            if (memberships.Count == 0) return [];

            var roleIds = memberships.SelectMany(m => m.RoleIds).Distinct().ToArray();
            var leadRoleIds = roleIds.Length == 0
                ? new HashSet<Guid>()
                : (await db.RolePermissions.AsNoTracking().IgnoreQueryFilters()
                    .Where(rp => roleIds.Contains(rp.RoleId)
                        && (rp.PermissionKey == P.Leads.View || rp.PermissionKey == P.Leads.Approve || rp.PermissionKey == P.Deals.View))
                    .Select(rp => rp.RoleId)
                    .Distinct()
                    .ToListAsync(ct))
                    .ToHashSet();

            var staff = new List<AudienceRecipient>();
            foreach (var m in memberships)
            {
                var explicitRevoke = m.Revoked.Contains(P.Leads.View) && m.Revoked.Contains(P.Leads.Approve);
                var allowed = m.IsCompanyOwner
                    || m.Granted.Contains(P.Leads.View)
                    || m.Granted.Contains(P.Leads.Approve)
                    || m.RoleIds.Any(leadRoleIds.Contains);

                if (allowed && !explicitRevoke)
                {
                    staff.Add(new AudienceRecipient(m.UserId, m.TenantId, IsPlatformVip: false));
                }
            }

            return staff;
        }
    }

    public async Task<(bool Exists, string? FullName)> GetActiveCompanyEmployeeAsync(
        Guid tenantId,
        Guid userId,
        CancellationToken ct = default)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var name = await db.CompanyMemberships.AsNoTracking().IgnoreQueryFilters()
                .Where(m => m.TenantId == tenantId && m.UserId == userId && m.Status == MembershipStatus.Active && !m.IsDeleted)
                .Select(m => m.FullName)
                .FirstOrDefaultAsync(ct);

            return (name is not null, name);
        }
    }
}

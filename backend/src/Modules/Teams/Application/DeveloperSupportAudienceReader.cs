using Microsoft.EntityFrameworkCore;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Teams.Application;

/// <summary>
/// Read-only developer support staff resolver owned by Teams.
/// Returns active Developer employees who own the company or hold chat.takeover / chat.view permissions,
/// so waiting-for-human escalations reach authorized advisors without leaking cross-module DbContexts.
/// </summary>
public sealed class DeveloperSupportAudienceReader(
    TeamsDbContext db,
    TenantContext mutableTenantContext) : IDeveloperSupportAudienceReader
{
    public async Task<IReadOnlyList<AudienceRecipient>> GetDeveloperChatStaffAsync(
        Guid developerTenantId,
        CancellationToken ct = default)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var memberships = await db.CompanyMemberships.AsNoTracking().IgnoreQueryFilters()
                .Where(m => m.TenantId == developerTenantId && m.Status == MembershipStatus.Active && !m.IsDeleted)
                .Select(m => new
                {
                    m.Id,
                    m.UserId,
                    m.TenantId,
                    m.IsCompanyOwner,
                    RoleIds = m.MembershipRoles.Select(r => r.RoleId).ToList(),
                    GrantedOverrides = m.PermissionOverrides.Where(o => o.IsGranted).Select(o => o.PermissionKey).ToList(),
                    RevokedOverrides = m.PermissionOverrides.Where(o => !o.IsGranted).Select(o => o.PermissionKey).ToList()
                })
                .ToListAsync(ct);

            if (memberships.Count == 0) return [];

            var allRoleIds = memberships.SelectMany(m => m.RoleIds).Distinct().ToArray();
            var chatRoleIds = allRoleIds.Length == 0
                ? new HashSet<Guid>()
                : (await db.RolePermissions.AsNoTracking().IgnoreQueryFilters()
                    .Where(rp => allRoleIds.Contains(rp.RoleId)
                        && (rp.PermissionKey == P.Chat.Takeover || rp.PermissionKey == P.Chat.Reply || rp.PermissionKey == P.Chat.View))
                    .Select(rp => rp.RoleId)
                    .Distinct()
                    .ToListAsync(ct))
                    .ToHashSet();

            var staff = new List<AudienceRecipient>();
            foreach (var m in memberships)
            {
                // Who may not see the chats must not read them in a notification either.
                var mayNotSee = !m.IsCompanyOwner && m.RevokedOverrides.Contains(P.Chat.View);
                var hasPerm = m.IsCompanyOwner
                    || m.GrantedOverrides.Contains(P.Chat.Takeover)
                    || m.GrantedOverrides.Contains(P.Chat.View)
                    || m.RoleIds.Any(chatRoleIds.Contains);

                if (hasPerm && !mayNotSee)
                {
                    staff.Add(new AudienceRecipient(m.UserId, m.TenantId, IsPlatformVip: false));
                }
            }

            return staff;
        }
    }

    public async Task<string?> GetUserFullNameAsync(Guid userId, CancellationToken ct = default)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            return await db.CompanyMemberships.AsNoTracking().IgnoreQueryFilters()
                .Where(m => m.UserId == userId && !m.IsDeleted)
                .OrderByDescending(m => m.Status == MembershipStatus.Active)
                .Select(m => m.FullName)
                .FirstOrDefaultAsync(ct);
        }
    }
}

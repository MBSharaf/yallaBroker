using Microsoft.EntityFrameworkCore;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Contracts;
using Platform.Shared.Security;

namespace Platform.Modules.Teams.Application;

/// <summary>
/// Resolves active Brokerage team members strictly within the caller's live DataScope:
///   - Own:     caller only
///   - Team:    members of caller's TeamGroup only (or caller only if unassigned)
///   - Company: all active members of the caller's Brokerage tenant
/// </summary>
public sealed class BrokerageTeamScopeReader(TeamsDbContext db) : IBrokerageTeamScopeReader
{
    private const int MaxScopedMembers = 200;

    public async Task<IReadOnlyList<ScopedBrokerMember>> GetScopedMembersAsync(
        Guid tenantId,
        Guid viewerUserId,
        DataScope scope,
        Guid? viewerTeamId,
        CancellationToken ct = default)
    {
        var query = db.CompanyMemberships.AsNoTracking()
            .Where(m => m.TenantId == tenantId && m.Status == MembershipStatus.Active);

        query = scope switch
        {
            DataScope.Own => query.Where(m => m.UserId == viewerUserId),
            DataScope.Team => viewerTeamId.HasValue
                ? query.Where(m => m.TeamId == viewerTeamId.Value)
                : query.Where(m => m.UserId == viewerUserId),
            DataScope.Company => query,
            _ => query.Where(m => m.UserId == viewerUserId)
        };

        return await query
            .OrderBy(m => m.FullName)
            .Take(MaxScopedMembers)
            .Select(m => new ScopedBrokerMember(
                m.UserId,
                m.Id,
                m.FullName,
                m.Email,
                m.JobTitle,
                m.TeamId,
                m.Team != null ? m.Team.Name : null,
                m.DataScope,
                m.IsCompanyOwner,
                m.JoinedAtUtc))
            .ToListAsync(ct);
    }
}

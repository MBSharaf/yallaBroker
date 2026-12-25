using Microsoft.EntityFrameworkCore;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Teams.Application;

/// <summary>A stopped employee frees the seat, and an invitation that still works holds one.</summary>
public sealed class CompanySeatCounter(TeamsDbContext db, TenantContext tenantContext, IDateTimeProvider clock) : ICompanySeatCounter
{
    public async Task<IReadOnlyDictionary<Guid, CompanyCount>> CountAsync(Guid? companyId, DateOnly addedInMonth, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var now = clock.UtcNow;
        var from = addedInMonth.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = from.AddMonths(1);

        // Deleted employees too: they were added in that month all the same.
        var members = await db.CompanyMemberships.AsNoTracking().IgnoreQueryFilters()
            .Where(m => companyId == null || m.TenantId == companyId)
            .GroupBy(m => m.TenantId)
            .Select(g => new
            {
                g.Key,
                Used = g.Count(m => !m.IsDeleted && m.Status != MembershipStatus.Deactivated),
                Added = g.Count(m => m.CreatedAtUtc >= from && m.CreatedAtUtc < to)
            })
            .ToDictionaryAsync(g => g.Key, cancellationToken);
        var invitations = await db.Invitations.AsNoTracking()
            .Where(i => (companyId == null || i.TenantId == companyId) && i.Status == InvitationStatus.Pending && i.ExpiresAtUtc > now)
            .GroupBy(i => i.TenantId)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.Key, g => g.Count, cancellationToken);

        return members.ToDictionary(g => g.Key, g => new CompanyCount(g.Value.Used + invitations.GetValueOrDefault(g.Key), g.Value.Added));
    }
}

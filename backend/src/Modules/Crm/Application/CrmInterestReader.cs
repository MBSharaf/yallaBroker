using Microsoft.EntityFrameworkCore;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Crm.Application;

public sealed class CrmInterestReader(CrmDbContext db, TenantContext tenant) : ICrmInterestReader
{
    public async Task<IReadOnlyList<InterestedBroker>> GetInterestedBrokersAsync(Guid developerTenantId, Guid projectId, CancellationToken ct = default)
    {
        using var bypass = tenant.BeginTemporarySystemBypass();
        var closedLeads = db.Deals.Where(d => d.LeadId != null && (d.Status == DealStatus.Lost || d.Status == DealStatus.Rejected)).Select(d => d.LeadId);

        // A client of the developer itself has the developer's id on both sides. A converted client stays only while their deal does.
        var clients = await db.Leads.AsNoTracking()
            .Where(l => l.DeveloperTenantId == developerTenantId && l.ProjectId == projectId && l.BrokerageTenantId != developerTenantId
                && l.Status != LeadStatus.Rejected && l.Status != LeadStatus.Archived
                && (l.Status != LeadStatus.Converted || !closedLeads.Contains(l.Id)))
            .Select(l => new { l.BrokerUserId, l.BrokerageTenantId, l.UnitId, l.UnitCode })
            .Distinct().ToListAsync(ct);
        var deals = await db.Deals.AsNoTracking()
            .Where(d => d.DeveloperTenantId == developerTenantId && d.ProjectId == projectId && d.BrokerageTenantId != developerTenantId
                && d.Status != DealStatus.Lost && d.Status != DealStatus.Rejected)
            .Select(d => new { d.BrokerUserId, d.BrokerageTenantId, d.UnitId, d.UnitCode })
            .Distinct().ToListAsync(ct);
        return clients.Concat(deals).Distinct()
            .Select(b => new InterestedBroker(b.BrokerUserId, b.BrokerageTenantId, b.UnitId, b.UnitCode)).ToList();
    }
}

using Microsoft.EntityFrameworkCore;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.Crm.Application;

public sealed class CrmMetricsReader(CrmDbContext db) : ICrmMetricsReader
{
    public async Task<BrokerCrmCounts> GetBrokerCrmCountsAsync(
        Guid brokerageTenantId,
        Guid brokerUserId,
        CancellationToken ct = default)
    {
        var leads = await db.Leads.AsNoTracking()
            .CountAsync(l => l.BrokerageTenantId == brokerageTenantId
                && l.BrokerUserId == brokerUserId
                && l.Status != LeadStatus.Archived, ct);

        var deals = await db.Deals.AsNoTracking()
            .CountAsync(d => d.BrokerageTenantId == brokerageTenantId
                && d.BrokerUserId == brokerUserId, ct);

        return new BrokerCrmCounts(leads, deals);
    }

    public async Task<DeveloperCrmKpiSummary> GetDeveloperCrmKpisAsync(
        Guid developerTenantId,
        CancellationToken ct = default)
    {
        var leadCounts = await db.Leads.AsNoTracking()
            .Where(l => l.DeveloperTenantId == developerTenantId && l.Status != LeadStatus.Archived)
            .GroupBy(l => l.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        var dealCounts = await db.Deals.AsNoTracking()
            .Where(d => d.DeveloperTenantId == developerTenantId)
            .GroupBy(d => d.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        int LeadOf(LeadStatus s) => leadCounts.FirstOrDefault(x => x.Status == s)?.Count ?? 0;
        var totalLeads = leadCounts.Sum(x => x.Count);
        var pendingLeads = LeadOf(LeadStatus.Pending) + LeadOf(LeadStatus.UnderReview);
        var activeLeads = pendingLeads + LeadOf(LeadStatus.Accepted) + LeadOf(LeadStatus.UpdateRequested);

        var totalDeals = dealCounts.Sum(x => x.Count);
        var completedDeals = dealCounts.FirstOrDefault(x => x.Status == DealStatus.Sold)?.Count ?? 0;

        return new DeveloperCrmKpiSummary(totalLeads, pendingLeads, activeLeads, totalDeals, completedDeals);
    }
}

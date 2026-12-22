using Microsoft.EntityFrameworkCore;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Crm.Application;

/// <summary>
/// Aggregate-only CRM metrics for Platform Analytics (BR-06: strictly ZERO private notes,
/// lead ownership edits, deal commercial mutations, or individual buyer PII exposed).
/// </summary>
public sealed class CrmPlatformMetricsReader(
    CrmDbContext db,
    TenantContext mutableTenantContext) : ICrmPlatformMetricsReader
{
    public async Task<CrmPlatformMetrics> GetCrmPlatformMetricsAsync(CancellationToken cancellationToken = default)
    {
        using var bypass = mutableTenantContext.BeginTemporarySystemBypass();

        var leadStatuses = await db.Leads.AsNoTracking().IgnoreQueryFilters()
            .Where(l => !l.IsDeleted)
            .GroupBy(l => l.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);

        var dealStatuses = await db.Deals.AsNoTracking().IgnoreQueryFilters()
            .Where(d => !d.IsDeleted)
            .GroupBy(d => d.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);

        var activeLeads = leadStatuses
            .Where(s => s.Status is LeadStatus.Pending or LeadStatus.UnderReview or LeadStatus.Accepted or LeadStatus.UpdateRequested)
            .Sum(s => s.Count);
        var closedSoldDeals = dealStatuses.Where(s => s.Status is DealStatus.Sold or DealStatus.Contracted).Sum(s => s.Count);

        return new CrmPlatformMetrics(
            TotalLeads: leadStatuses.Sum(s => s.Count),
            ActiveLeads: activeLeads,
            TotalDeals: dealStatuses.Sum(s => s.Count),
            ClosedSoldDeals: closedSoldDeals);
    }
}

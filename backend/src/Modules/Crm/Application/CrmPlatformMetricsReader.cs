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
            .Select(l => l.Status)
            .ToListAsync(cancellationToken);

        var dealStatuses = await db.Deals.AsNoTracking().IgnoreQueryFilters()
            .Where(d => !d.IsDeleted)
            .Select(d => d.Status)
            .ToListAsync(cancellationToken);

        var activeLeads = leadStatuses.Count(s => s is LeadStatus.Pending or LeadStatus.UnderReview or LeadStatus.Accepted or LeadStatus.UpdateRequested);
        var closedSoldDeals = dealStatuses.Count(s => s is DealStatus.Sold or DealStatus.Contracted);

        return new CrmPlatformMetrics(
            TotalLeads: leadStatuses.Count,
            ActiveLeads: activeLeads,
            TotalDeals: dealStatuses.Count,
            ClosedSoldDeals: closedSoldDeals);
    }
}

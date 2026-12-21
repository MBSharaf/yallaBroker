using Microsoft.EntityFrameworkCore;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.Crm.Application;

/// <summary>
/// Read-only live CRM funnel, employee performance, and partner report provider (FR-28).
/// Strictly honors Own / Team / Company DataScope via scopedEmployeeUserIds / scopedBrokerUserIds.
/// </summary>
public sealed class CrmReportReader(CrmDbContext db) : ICrmReportReader
{
    public async Task<DeveloperCrmReportData> GetDeveloperCrmReportAsync(
        Guid developerTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        IReadOnlyCollection<Guid>? scopedEmployeeUserIds,
        CancellationToken ct = default)
    {
        var leadsQuery = db.Leads.AsNoTracking()
            .Where(l => l.DeveloperTenantId == developerTenantId
                && l.SubmittedAtUtc >= fromUtc
                && l.SubmittedAtUtc <= toUtc);

        var dealsQuery = db.Deals.AsNoTracking()
            .Where(d => d.DeveloperTenantId == developerTenantId
                && d.CreatedAtUtc >= fromUtc
                && d.CreatedAtUtc <= toUtc);

        if (scopedEmployeeUserIds is not null)
        {
            leadsQuery = leadsQuery.Where(l => l.AssignedEmployeeUserId.HasValue && scopedEmployeeUserIds.Contains(l.AssignedEmployeeUserId.Value));
            dealsQuery = dealsQuery.Where(d => d.ResponsibleEmployeeUserId.HasValue && scopedEmployeeUserIds.Contains(d.ResponsibleEmployeeUserId.Value));
        }

        var leads = await leadsQuery
            .Select(l => new
            {
                l.Id,
                l.Status,
                l.ProjectId,
                l.ProjectName,
                l.BrokerageTenantId,
                l.BrokerageName,
                l.AssignedEmployeeUserId,
                l.AssignedEmployeeDisplayName,
                l.CurrencyCode
            })
            .ToListAsync(ct);

        var deals = await dealsQuery
            .Select(d => new
            {
                d.Id,
                d.Status,
                d.DealValue,
                d.CurrencyCode,
                d.ProjectId,
                d.ProjectName,
                d.BrokerageTenantId,
                d.BrokerageName,
                d.ResponsibleEmployeeUserId,
                d.ResponsibleEmployeeDisplayName
            })
            .ToListAsync(ct);

        var activeDeals = deals.Where(d => d.Status is not (DealStatus.Sold or DealStatus.Lost or DealStatus.Rejected)).ToList();
        var soldDeals = deals.Where(d => d.Status == DealStatus.Sold).ToList();
        var currency = deals.FirstOrDefault()?.CurrencyCode ?? leads.FirstOrDefault()?.CurrencyCode ?? "EGP";

        var leadsByStatus = Enum.GetValues<LeadStatus>()
            .Select(s => new StatusCountBucket((byte)s, s.ToString(), leads.Count(l => l.Status == s)))
            .Where(b => b.Count > 0)
            .ToList();

        var dealsByStatus = Enum.GetValues<DealStatus>()
            .Select(s => new StatusCountBucket((byte)s, s.ToString(), deals.Count(d => d.Status == s)))
            .Where(b => b.Count > 0)
            .ToList();

        // Employee performance (grouped by assigned/responsible user)
        var employeeIds = leads.Where(l => l.AssignedEmployeeUserId.HasValue).Select(l => l.AssignedEmployeeUserId!.Value)
            .Concat(deals.Where(d => d.ResponsibleEmployeeUserId.HasValue).Select(d => d.ResponsibleEmployeeUserId!.Value))
            .Distinct()
            .ToList();

        var employeeRows = employeeIds.Select(uid =>
        {
            var empLeads = leads.Where(l => l.AssignedEmployeeUserId == uid).ToList();
            var empDeals = deals.Where(d => d.ResponsibleEmployeeUserId == uid).ToList();
            var empSold = empDeals.Where(d => d.Status == DealStatus.Sold).ToList();
            var empActive = empDeals.Count(d => d.Status is not (DealStatus.Sold or DealStatus.Lost or DealStatus.Rejected));
            var name = empLeads.FirstOrDefault(l => !string.IsNullOrWhiteSpace(l.AssignedEmployeeDisplayName))?.AssignedEmployeeDisplayName
                ?? empDeals.FirstOrDefault(d => !string.IsNullOrWhiteSpace(d.ResponsibleEmployeeDisplayName))?.ResponsibleEmployeeDisplayName
                ?? "Employee";
            var convRate = empLeads.Count > 0 ? decimal.Round((decimal)empDeals.Count * 100m / empLeads.Count, 1) : 0m;

            return new EmployeePerformanceReportRow(
                uid,
                name,
                AssignedLeads: empLeads.Count,
                AcceptedLeads: empLeads.Count(l => l.Status is LeadStatus.Accepted or LeadStatus.Converted),
                ActiveDeals: empActive,
                SoldDeals: empSold.Count,
                ClosedDealValue: decimal.Round(empSold.Sum(d => d.DealValue), 2),
                ConversionRatePercent: convRate);
        })
        .OrderByDescending(e => e.ClosedDealValue)
        .ThenByDescending(e => e.SoldDeals)
        .ThenByDescending(e => e.AssignedLeads)
        .Take(50)
        .ToList();

        // Top partner brokerages
        var brokerageIds = leads.Select(l => l.BrokerageTenantId)
            .Concat(deals.Select(d => d.BrokerageTenantId))
            .Distinct()
            .ToList();

        var topBrokerages = brokerageIds.Select(bid =>
        {
            var bLeads = leads.Where(l => l.BrokerageTenantId == bid).ToList();
            var bDeals = deals.Where(d => d.BrokerageTenantId == bid).ToList();
            var bSold = bDeals.Where(d => d.Status == DealStatus.Sold).ToList();
            var name = bDeals.FirstOrDefault()?.BrokerageName ?? bLeads.FirstOrDefault()?.BrokerageName ?? "Brokerage";
            return new PartnerPerformanceReportRow(
                bid, name, bLeads.Count, bDeals.Count, bSold.Count, decimal.Round(bSold.Sum(d => d.DealValue), 2));
        })
        .OrderByDescending(p => p.ClosedDealValue)
        .ThenByDescending(p => p.DealsCount)
        .ThenByDescending(p => p.LeadsCount)
        .Take(25)
        .ToList();

        // Project CRM breakdown
        var projectIds = leads.Select(l => l.ProjectId).Concat(deals.Select(d => d.ProjectId)).Distinct().ToList();
        var projectRows = projectIds.Select(pid =>
        {
            var pLeads = leads.Where(l => l.ProjectId == pid).ToList();
            var pDeals = deals.Where(d => d.ProjectId == pid).ToList();
            var pSold = pDeals.Where(d => d.Status == DealStatus.Sold).ToList();
            var name = pDeals.FirstOrDefault()?.ProjectName ?? pLeads.FirstOrDefault()?.ProjectName ?? "Project";
            return new ProjectCrmBreakdownRow(
                pid, name, pLeads.Count, pDeals.Count, pSold.Count, decimal.Round(pSold.Sum(d => d.DealValue), 2));
        })
        .OrderByDescending(p => p.ClosedDealValue)
        .ThenByDescending(p => p.LeadsCount)
        .Take(50)
        .ToList();

        var convertedCount = leads.Count(l => l.Status == LeadStatus.Converted);
        var leadToDealPct = leads.Count > 0 ? decimal.Round((decimal)Math.Max(convertedCount, deals.Count) * 100m / leads.Count, 1) : 0m;
        var winRatePct = deals.Count > 0 ? decimal.Round((decimal)soldDeals.Count * 100m / deals.Count, 1) : 0m;

        return new DeveloperCrmReportData(
            TotalLeadsInPeriod: leads.Count,
            PendingLeads: leads.Count(l => l.Status is LeadStatus.Pending or LeadStatus.UnderReview or LeadStatus.UpdateRequested),
            AcceptedLeads: leads.Count(l => l.Status == LeadStatus.Accepted),
            RejectedLeads: leads.Count(l => l.Status == LeadStatus.Rejected),
            ConvertedLeads: convertedCount,
            TotalDealsInPeriod: deals.Count,
            ActiveDeals: activeDeals.Count,
            ReservedDeals: deals.Count(d => d.Status is DealStatus.Reserved or DealStatus.Contracted),
            SoldDeals: soldDeals.Count,
            LostOrRejectedDeals: deals.Count(d => d.Status is DealStatus.Lost or DealStatus.Rejected),
            TotalPipelineValue: decimal.Round(activeDeals.Sum(d => d.DealValue), 2),
            ClosedSoldValue: decimal.Round(soldDeals.Sum(d => d.DealValue), 2),
            CurrencyCode: currency,
            LeadToDealConversionPercent: Math.Min(100m, leadToDealPct),
            DealWinRatePercent: winRatePct,
            LeadsByStatus: leadsByStatus,
            DealsByStatus: dealsByStatus,
            EmployeePerformance: employeeRows,
            TopBrokerages: topBrokerages,
            ProjectBreakdown: projectRows);
    }

    public async Task<BrokerageCrmReportData> GetBrokerageCrmReportAsync(
        Guid brokerageTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        IReadOnlyCollection<Guid>? scopedBrokerUserIds,
        CancellationToken ct = default)
    {
        var leadsQuery = db.Leads.AsNoTracking()
            .Where(l => l.BrokerageTenantId == brokerageTenantId
                && l.SubmittedAtUtc >= fromUtc
                && l.SubmittedAtUtc <= toUtc);

        var dealsQuery = db.Deals.AsNoTracking()
            .Where(d => d.BrokerageTenantId == brokerageTenantId
                && d.CreatedAtUtc >= fromUtc
                && d.CreatedAtUtc <= toUtc);

        if (scopedBrokerUserIds is not null)
        {
            leadsQuery = leadsQuery.Where(l => scopedBrokerUserIds.Contains(l.BrokerUserId));
            dealsQuery = dealsQuery.Where(d => scopedBrokerUserIds.Contains(d.BrokerUserId));
        }

        var leads = await leadsQuery
            .Select(l => new
            {
                l.Id,
                l.Status,
                l.ProjectId,
                l.ProjectName,
                l.DeveloperTenantId,
                l.DeveloperName,
                l.BrokerUserId,
                l.BrokerDisplayName,
                l.CurrencyCode
            })
            .ToListAsync(ct);

        var deals = await dealsQuery
            .Select(d => new
            {
                d.Id,
                d.Status,
                d.DealValue,
                d.CurrencyCode,
                d.ProjectId,
                d.ProjectName,
                d.DeveloperTenantId,
                d.DeveloperName,
                d.BrokerUserId,
                d.BrokerDisplayName
            })
            .ToListAsync(ct);

        var activeDeals = deals.Where(d => d.Status is not (DealStatus.Sold or DealStatus.Lost or DealStatus.Rejected)).ToList();
        var soldDeals = deals.Where(d => d.Status == DealStatus.Sold).ToList();
        var currency = deals.FirstOrDefault()?.CurrencyCode ?? leads.FirstOrDefault()?.CurrencyCode ?? "EGP";

        var leadsByStatus = Enum.GetValues<LeadStatus>()
            .Select(s => new StatusCountBucket((byte)s, s.ToString(), leads.Count(l => l.Status == s)))
            .Where(b => b.Count > 0)
            .ToList();

        var dealsByStatus = Enum.GetValues<DealStatus>()
            .Select(s => new StatusCountBucket((byte)s, s.ToString(), deals.Count(d => d.Status == s)))
            .Where(b => b.Count > 0)
            .ToList();

        var brokerIds = leads.Select(l => l.BrokerUserId).Concat(deals.Select(d => d.BrokerUserId)).Distinct().ToList();
        var brokerRows = brokerIds.Select(uid =>
        {
            var bLeads = leads.Where(l => l.BrokerUserId == uid).ToList();
            var bDeals = deals.Where(d => d.BrokerUserId == uid).ToList();
            var bSold = bDeals.Where(d => d.Status == DealStatus.Sold).ToList();
            var bActive = bDeals.Count(d => d.Status is not (DealStatus.Sold or DealStatus.Lost or DealStatus.Rejected));
            var name = bLeads.FirstOrDefault()?.BrokerDisplayName ?? bDeals.FirstOrDefault()?.BrokerDisplayName ?? "Broker";
            var convRate = bLeads.Count > 0 ? decimal.Round((decimal)bDeals.Count * 100m / bLeads.Count, 1) : 0m;

            return new EmployeePerformanceReportRow(
                uid, name, bLeads.Count,
                AcceptedLeads: bLeads.Count(l => l.Status is LeadStatus.Accepted or LeadStatus.Converted),
                ActiveDeals: bActive,
                SoldDeals: bSold.Count,
                ClosedDealValue: decimal.Round(bSold.Sum(d => d.DealValue), 2),
                ConversionRatePercent: convRate);
        })
        .OrderByDescending(b => b.ClosedDealValue)
        .ThenByDescending(b => b.SoldDeals)
        .ThenByDescending(b => b.AssignedLeads)
        .Take(50)
        .ToList();

        var devIds = leads.Select(l => l.DeveloperTenantId).Concat(deals.Select(d => d.DeveloperTenantId)).Distinct().ToList();
        var topDevelopers = devIds.Select(did =>
        {
            var dLeads = leads.Where(l => l.DeveloperTenantId == did).ToList();
            var dDeals = deals.Where(d => d.DeveloperTenantId == did).ToList();
            var dSold = dDeals.Where(d => d.Status == DealStatus.Sold).ToList();
            var name = dDeals.FirstOrDefault()?.DeveloperName ?? dLeads.FirstOrDefault()?.DeveloperName ?? "Developer";
            return new PartnerPerformanceReportRow(
                did, name, dLeads.Count, dDeals.Count, dSold.Count, decimal.Round(dSold.Sum(d => d.DealValue), 2));
        })
        .OrderByDescending(p => p.ClosedDealValue)
        .ThenByDescending(p => p.DealsCount)
        .Take(25)
        .ToList();

        var projectIds = leads.Select(l => l.ProjectId).Concat(deals.Select(d => d.ProjectId)).Distinct().ToList();
        var topProjects = projectIds.Select(pid =>
        {
            var pLeads = leads.Where(l => l.ProjectId == pid).ToList();
            var pDeals = deals.Where(d => d.ProjectId == pid).ToList();
            var pSold = pDeals.Where(d => d.Status == DealStatus.Sold).ToList();
            var name = pDeals.FirstOrDefault()?.ProjectName ?? pLeads.FirstOrDefault()?.ProjectName ?? "Project";
            return new ProjectCrmBreakdownRow(
                pid, name, pLeads.Count, pDeals.Count, pSold.Count, decimal.Round(pSold.Sum(d => d.DealValue), 2));
        })
        .OrderByDescending(p => p.ClosedDealValue)
        .ThenByDescending(p => p.LeadsCount)
        .Take(25)
        .ToList();

        var convertedCount = leads.Count(l => l.Status == LeadStatus.Converted);
        var leadToDealPct = leads.Count > 0 ? decimal.Round((decimal)Math.Max(convertedCount, deals.Count) * 100m / leads.Count, 1) : 0m;
        var winRatePct = deals.Count > 0 ? decimal.Round((decimal)soldDeals.Count * 100m / deals.Count, 1) : 0m;

        return new BrokerageCrmReportData(
            TotalLeadsInPeriod: leads.Count,
            PendingLeads: leads.Count(l => l.Status is LeadStatus.Pending or LeadStatus.UnderReview or LeadStatus.UpdateRequested),
            AcceptedLeads: leads.Count(l => l.Status == LeadStatus.Accepted),
            RejectedLeads: leads.Count(l => l.Status == LeadStatus.Rejected),
            ConvertedLeads: convertedCount,
            TotalDealsInPeriod: deals.Count,
            ActiveDeals: activeDeals.Count,
            ReservedDeals: deals.Count(d => d.Status is DealStatus.Reserved or DealStatus.Contracted),
            SoldDeals: soldDeals.Count,
            LostOrRejectedDeals: deals.Count(d => d.Status is DealStatus.Lost or DealStatus.Rejected),
            TotalPipelineValue: decimal.Round(activeDeals.Sum(d => d.DealValue), 2),
            ClosedSoldValue: decimal.Round(soldDeals.Sum(d => d.DealValue), 2),
            CurrencyCode: currency,
            LeadToDealConversionPercent: Math.Min(100m, leadToDealPct),
            DealWinRatePercent: winRatePct,
            LeadsByStatus: leadsByStatus,
            DealsByStatus: dealsByStatus,
            BrokerPerformance: brokerRows,
            TopDevelopers: topDevelopers,
            TopProjects: topProjects);
    }
}

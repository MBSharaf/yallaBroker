using Microsoft.EntityFrameworkCore;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Commissions.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.Commissions.Application;

/// <summary>
/// Read-only live Commission report provider (FR-28).
/// Strictly respects IsDisclosedToBrokerage for Brokerage reports so undisclosed developer accruals never leak.
/// </summary>
public sealed class CommissionReportReader(CommissionsDbContext db) : ICommissionReportReader
{
    public async Task<CommissionReportSummary> GetDeveloperCommissionReportAsync(
        Guid developerTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        CancellationToken ct = default)
    {
        var rows = await db.CommissionRecords.AsNoTracking()
            .Where(r => r.DeveloperTenantId == developerTenantId
                && r.CreatedAtUtc >= fromUtc
                && r.CreatedAtUtc <= toUtc)
            .Select(r => new
            {
                r.Status,
                r.TotalCommissionAmount,
                r.PaidAmount,
                r.RemainingAmount,
                r.CurrencyCode
            })
            .ToListAsync(ct);

        return Summarize(rows.Select(r => (r.Status, r.TotalCommissionAmount, r.PaidAmount, r.RemainingAmount, r.CurrencyCode)).ToList());
    }

    public async Task<CommissionReportSummary> GetBrokerageDisclosedCommissionReportAsync(
        Guid brokerageTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        IReadOnlyCollection<Guid>? scopedBrokerUserIds,
        CancellationToken ct = default)
    {
        var query = db.CommissionRecords.AsNoTracking()
            .Where(r => r.BrokerageTenantId == brokerageTenantId
                && r.IsDisclosedToBrokerage
                && r.CreatedAtUtc >= fromUtc
                && r.CreatedAtUtc <= toUtc);

        if (scopedBrokerUserIds is not null)
        {
            query = query.Where(r => scopedBrokerUserIds.Contains(r.BrokerUserId));
        }

        var rows = await query
            .Select(r => new
            {
                r.Status,
                r.TotalCommissionAmount,
                r.PaidAmount,
                r.RemainingAmount,
                r.CurrencyCode
            })
            .ToListAsync(ct);

        return Summarize(rows.Select(r => (r.Status, r.TotalCommissionAmount, r.PaidAmount, r.RemainingAmount, r.CurrencyCode)).ToList());
    }

    private static CommissionReportSummary Summarize(
        IReadOnlyList<(CommissionStatus Status, decimal Total, decimal Paid, decimal Remaining, string Currency)> rows)
    {
        var active = rows.Where(r => r.Status != CommissionStatus.Cancelled).ToList();
        var currency = active.FirstOrDefault().Currency ?? rows.FirstOrDefault().Currency ?? "EGP";

        return new CommissionReportSummary(
            TotalRecords: rows.Count,
            PendingCount: rows.Count(r => r.Status == CommissionStatus.Pending),
            EligibleCount: rows.Count(r => r.Status == CommissionStatus.Eligible),
            ApprovedCount: rows.Count(r => r.Status == CommissionStatus.Approved),
            PartiallyPaidCount: rows.Count(r => r.Status == CommissionStatus.PartiallyPaid),
            PaidCount: rows.Count(r => r.Status == CommissionStatus.Paid),
            CancelledCount: rows.Count(r => r.Status == CommissionStatus.Cancelled),
            TotalAccruedAmount: CommissionRecord.RoundMoney(active.Sum(r => r.Total)),
            TotalPaidAmount: CommissionRecord.RoundMoney(active.Sum(r => r.Paid)),
            TotalRemainingAmount: CommissionRecord.RoundMoney(active.Sum(r => r.Remaining)),
            CurrencyCode: currency);
    }
}

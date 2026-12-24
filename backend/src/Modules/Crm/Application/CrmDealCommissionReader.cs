using Microsoft.EntityFrameworkCore;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Crm.Application;

/// <summary>
/// Cross-module read adapter owned by CRM so Platform.Modules.Commissions can validate a Developer's Deal
/// and enrich its UnitType without ever referencing CrmDbContext directly.
/// </summary>
public sealed class CrmDealCommissionReader(
    CrmDbContext db,
    ICatalogUnitLifecycleWriter catalogWriter) : ICrmDealCommissionReader
{
    public async Task<Result<CommissionDealSnapshot>> GetDeveloperDealSnapshotAsync(
        Guid developerTenantId,
        Guid dealId,
        CancellationToken ct = default)
    {
        var deal = await db.Deals.AsNoTracking()
            .Where(d => d.Id == dealId && d.DeveloperTenantId == developerTenantId)
            .Select(d => new
            {
                d.Id,
                d.DealReference,
                d.DeveloperTenantId,
                d.DeveloperName,
                d.BrokerageTenantId,
                d.BrokerageName,
                d.BrokerUserId,
                d.BrokerDisplayName,
                d.ProjectId,
                d.ProjectName,
                d.UnitId,
                d.UnitCode,
                d.DealValue,
                d.CurrencyCode,
                Status = (byte)d.Status
            })
            .FirstOrDefaultAsync(ct);

        if (deal is null)
        {
            return Error.NotFound("DEAL_NOT_FOUND", "Deal not found for this developer.");
        }

        byte? unitType = null;
        decimal? unitCommission = null;
        if (deal.UnitId.HasValue)
        {
            var unitRes = await catalogWriter.GetDeveloperUnitAsync(developerTenantId, deal.UnitId.Value, ct);
            unitCommission = unitRes.IsSuccess ? unitRes.Value!.CommissionPercent : null;
            if (unitRes.IsSuccess && unitRes.Value is { UnitType: > 0 })
            {
                unitType = unitRes.Value.UnitType;
            }
        }

        return Result<CommissionDealSnapshot>.Success(new CommissionDealSnapshot(
            deal.Id,
            deal.DealReference,
            deal.DeveloperTenantId,
            deal.DeveloperName,
            deal.BrokerageTenantId,
            deal.BrokerageName,
            deal.BrokerUserId,
            deal.BrokerDisplayName,
            deal.ProjectId,
            deal.ProjectName,
            deal.UnitId,
            deal.UnitCode,
            unitType,
            deal.DealValue,
            deal.CurrencyCode,
            deal.Status,
            unitCommission));
    }
}

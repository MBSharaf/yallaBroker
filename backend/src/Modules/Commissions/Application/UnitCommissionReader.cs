using Microsoft.EntityFrameworkCore;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Commissions.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Commissions.Application;

/// <summary>
/// Tells a brokerage what it earns on a unit, with the same calculation that later makes the commission record.
/// The plan, its rules and what other brokerages earn never leave this class.
/// </summary>
public sealed class UnitCommissionReader(CommissionsDbContext db, TenantContext tenant, IDateTimeProvider clock) : IUnitCommissionReader
{
    public async Task<IReadOnlyDictionary<Guid, MarketplaceUnitCommission>> GetForBrokerageAsync(
        Guid brokerageTenantId, IReadOnlyCollection<MarketplaceUnitCard> units, CancellationToken ct = default)
    {
        if (units.Count == 0)
        {
            return new Dictionary<Guid, MarketplaceUnitCommission>();
        }

        var developerIds = units.Select(u => u.DeveloperId).Distinct().ToArray();
        List<CommissionPlan> plans;
        using (tenant.BeginTemporarySystemBypass())
        {
            plans = await db.CommissionPlans.AsNoTracking().Include(p => p.Rules)
                .Where(p => developerIds.Contains(p.TenantId) && p.IsActive).ToListAsync(ct);
        }

        var plansOf = plans.ToLookup(p => p.TenantId);
        var now = clock.UtcNow;
        var found = new Dictionary<Guid, MarketplaceUnitCommission>();
        foreach (var unit in units)
        {
            var result = CommissionCalculator.Evaluate(plansOf[unit.DeveloperId].ToList(), new CommissionEvaluationInput(
                unit.ProjectId, brokerageTenantId, unit.Id, unit.UnitType, unit.Price, now, unit.UnitCommissionPercent));
            if (result.TotalAmount > 0m)
            {
                found[unit.Id] = new MarketplaceUnitCommission(result.AppliedRatePercent, result.TotalAmount, result.BonusAmount);
            }
        }

        return found;
    }
}

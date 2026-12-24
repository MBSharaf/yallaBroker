using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Marketplace.Application;

/// <summary>Adds the commission of the reader's brokerage to units, for employees who may see commissions.</summary>
public sealed class UnitCommissionTags(IUnitCommissionReader commissions, IPermissionEvaluator permissions, ITenantContext caller)
{
    public async Task<IReadOnlyList<MarketplaceUnitCard>> AddAsync(IReadOnlyList<MarketplaceUnitCard> units, CancellationToken ct)
    {
        if (caller.TenantId is not { } brokerageId || caller.CompanyType != CompanyType.Brokerage || units.Count == 0
            || !await permissions.HasPermissionAsync(caller, P.Pipeline.CommissionsView, ct))
        {
            return units;
        }

        var found = await commissions.GetForBrokerageAsync(brokerageId, units, ct);
        return units.Select(unit => found.TryGetValue(unit.Id, out var commission) ? unit with { Commission = commission } : unit).ToList();
    }
}

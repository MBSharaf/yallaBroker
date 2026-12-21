using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Catalog.Application;

/// <summary>
/// Read-only lookup of Developer private VIP partner memberships for cross-module visibility checks
/// (e.g., Knowledge Center &amp; AI Knowledge Gateway Dual-VIP enforcement).
/// </summary>
public sealed class VipPartnerMembershipReader(
    CatalogDbContext db,
    TenantContext mutableTenantContext) : IVipPartnerMembershipReader
{
    public async Task<bool> IsPrivateVipPartnerAsync(
        Guid developerTenantId,
        Guid brokerageTenantId,
        CancellationToken ct = default)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            return await db.VipPartners.AsNoTracking().IgnoreQueryFilters()
                .AnyAsync(v => v.TenantId == developerTenantId
                    && v.BrokerageTenantId == brokerageTenantId, ct);
        }
    }

    public async Task<IReadOnlySet<Guid>> GetDevelopersGrantingPrivateVipAsync(
        Guid brokerageTenantId,
        CancellationToken ct = default)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var devIds = await db.VipPartners.AsNoTracking().IgnoreQueryFilters()
                .Where(v => v.BrokerageTenantId == brokerageTenantId)
                .Select(v => v.TenantId)
                .Distinct()
                .ToListAsync(ct);
            return devIds.ToHashSet();
        }
    }
}

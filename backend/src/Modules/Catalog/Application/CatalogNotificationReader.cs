using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Catalog.Application;

/// <summary>
/// Read-only Catalog context provider for Notifications fan-out.
/// Resolves effective Dual-VIP visibility (Project + Unit strictest rule), enforces SummaryOnly anti-leakage
/// (SafeUnitCode is ALWAYS null for SummaryOnly), and loads authorized private partner brokerages.
/// </summary>
public sealed class CatalogNotificationReader(
    CatalogDbContext db,
    ICompanyDirectory companies,
    TenantContext tenantContext) : ICatalogNotificationReader
{
    public async Task<CatalogNotificationContext?> GetProjectNotificationContextAsync(
        Guid projectId,
        Guid? unitId,
        CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();

        var project = await db.Projects.AsNoTracking().IgnoreQueryFilters()
            .Where(p => p.Id == projectId && !p.IsDeleted)
            .Select(p => new
            {
                p.Id,
                p.TenantId,
                p.Name,
                p.Status,
                p.VisibilityMode,
                p.EarlyAccessEndsAtUtc
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (project is null)
        {
            return null;
        }

        var unit = unitId.HasValue
            ? await db.Units.AsNoTracking().IgnoreQueryFilters()
                .Where(u => u.Id == unitId.Value && u.ProjectId == projectId && !u.IsDeleted)
                .Select(u => new
                {
                    u.Id,
                    u.Code,
                    u.Price,
                    u.CurrencyCode,
                    u.VisibilityMode,
                    u.EarlyAccessEndsAtUtc
                })
                .FirstOrDefaultAsync(cancellationToken)
            : null;

        var (effectiveMode, effectiveEarlyAccessEndsAt) = ResolveEffectiveVisibility(
            project.VisibilityMode, project.EarlyAccessEndsAtUtc,
            unit?.VisibilityMode, unit?.EarlyAccessEndsAtUtc);

        var partnerIds = new HashSet<Guid>();
        if (effectiveMode == VisibilityMode.MyVipPartnersOnly)
        {
            var devPartners = await db.VipPartners.AsNoTracking().IgnoreQueryFilters()
                .Where(vp => vp.TenantId == project.TenantId)
                .Select(vp => vp.BrokerageTenantId)
                .ToListAsync(cancellationToken);
            partnerIds.UnionWith(devPartners);

            var grants = await db.VisibilityGrants.AsNoTracking().IgnoreQueryFilters()
                .Where(g => g.TenantId == project.TenantId
                    && ((g.TargetKind == VisibilityTargetKind.Project && g.TargetId == project.Id)
                        || (unit != null && g.TargetKind == VisibilityTargetKind.Unit && g.TargetId == unit.Id)))
                .Select(g => g.BrokerageTenantId)
                .ToListAsync(cancellationToken);
            partnerIds.UnionWith(grants);
        }

        var devName = await companies.GetNameAsync(project.TenantId, cancellationToken) ?? "Developer";
        var safeUnitCode = effectiveMode == VisibilityMode.SummaryOnly ? null : unit?.Code;

        return new CatalogNotificationContext(
            DeveloperTenantId: project.TenantId,
            DeveloperName: devName,
            ProjectId: project.Id,
            ProjectName: project.Name,
            IsPublished: project.Status == ProjectStatus.Published,
            EffectiveVisibilityMode: (byte)effectiveMode,
            EarlyAccessEndsAtUtc: effectiveEarlyAccessEndsAt,
            SafeUnitCode: safeUnitCode,
            Price: unit?.Price,
            CurrencyCode: unit?.CurrencyCode ?? "EGP",
            AllowedPartnerBrokerageIds: partnerIds.ToList());
    }

    private static (VisibilityMode Mode, DateTime? EarlyAccessEndsAtUtc) ResolveEffectiveVisibility(
        VisibilityMode projectMode,
        DateTime? projectEndsAt,
        VisibilityMode? unitMode,
        DateTime? unitEndsAt)
    {
        if (unitMode is null)
        {
            return (projectMode, projectEndsAt);
        }

        // Strictest visibility wins between project and unit:
        // MyVipPartnersOnly > PlatformVipEarlyAccess > SummaryOnly > Public
        if (projectMode == VisibilityMode.MyVipPartnersOnly || unitMode == VisibilityMode.MyVipPartnersOnly)
        {
            return (VisibilityMode.MyVipPartnersOnly, null);
        }

        if (unitMode == VisibilityMode.PlatformVipEarlyAccess)
        {
            return (VisibilityMode.PlatformVipEarlyAccess, unitEndsAt);
        }

        if (projectMode == VisibilityMode.PlatformVipEarlyAccess)
        {
            return (VisibilityMode.PlatformVipEarlyAccess, projectEndsAt);
        }

        if (projectMode == VisibilityMode.SummaryOnly || unitMode == VisibilityMode.SummaryOnly)
        {
            return (VisibilityMode.SummaryOnly, null);
        }

        return (VisibilityMode.Public, null);
    }
}

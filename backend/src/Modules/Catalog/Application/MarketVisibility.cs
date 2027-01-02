using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;

namespace Platform.Modules.Catalog.Application;

/// <summary>The brokerage that looks at the marketplace.</summary>
public sealed record MarketViewer(Guid BrokerageId, bool IsPlatformVip);

/// <summary>What a brokerage may see: published, and open to it by the Dual VIP rules. The same rules as the policies in CatalogRlsScripts.</summary>
public static class MarketVisibility
{
    public static IQueryable<Project> VisibleProjects(this CatalogDbContext db, MarketViewer viewer, DateTime now)
        => db.Projects.AsNoTracking().IgnoreQueryFilters()
            .Where(p => !p.IsDeleted && p.Status == ProjectStatus.Published
                && (p.VisibilityMode == VisibilityMode.Public
                    || p.VisibilityMode == VisibilityMode.SummaryOnly
                    || (p.VisibilityMode == VisibilityMode.MyVipPartnersOnly && (
                        db.VipPartners.IgnoreQueryFilters().Any(v => v.TenantId == p.TenantId && v.BrokerageTenantId == viewer.BrokerageId)
                        || db.VisibilityGrants.IgnoreQueryFilters().Any(g =>
                            g.TenantId == p.TenantId && g.TargetKind == VisibilityTargetKind.Project
                            && g.TargetId == p.Id && g.BrokerageTenantId == viewer.BrokerageId)))
                    || (p.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess
                        && (viewer.IsPlatformVip || (p.EarlyAccessEndsAtUtc != null && p.EarlyAccessEndsAtUtc <= now)))));

    /// <summary>Units whose own setting opens them. Their project has a say too: use <see cref="VisibleUnits"/> unless you check it yourself.</summary>
    public static IQueryable<Unit> OpenUnits(this CatalogDbContext db, MarketViewer viewer, DateTime now)
        => db.Units.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted && u.Status != UnitStatus.Suspended
                && (u.VisibilityMode == VisibilityMode.Public
                    || u.VisibilityMode == VisibilityMode.SummaryOnly
                    || (u.VisibilityMode == VisibilityMode.MyVipPartnersOnly && (
                        db.VipPartners.IgnoreQueryFilters().Any(v => v.TenantId == u.TenantId && v.BrokerageTenantId == viewer.BrokerageId)
                        || db.VisibilityGrants.IgnoreQueryFilters().Any(g =>
                            g.TenantId == u.TenantId && g.TargetKind == VisibilityTargetKind.Unit
                            && g.TargetId == u.Id && g.BrokerageTenantId == viewer.BrokerageId)))
                    || (u.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess
                        && (viewer.IsPlatformVip || (u.EarlyAccessEndsAtUtc != null && u.EarlyAccessEndsAtUtc <= now)))));

    public static IQueryable<Unit> VisibleUnits(this CatalogDbContext db, MarketViewer viewer, DateTime now, bool excludeSummaryOnly)
        => db.OpenUnits(viewer, now)
            .Where(u => u.Project != null && !u.Project.IsDeleted && u.Project.Status == ProjectStatus.Published
                && (!excludeSummaryOnly || (u.VisibilityMode != VisibilityMode.SummaryOnly && u.Project.VisibilityMode != VisibilityMode.SummaryOnly))
                && (u.Project.VisibilityMode == VisibilityMode.Public
                    || u.Project.VisibilityMode == VisibilityMode.SummaryOnly
                    || (u.Project.VisibilityMode == VisibilityMode.MyVipPartnersOnly && (
                        db.VipPartners.IgnoreQueryFilters().Any(v => v.TenantId == u.Project.TenantId && v.BrokerageTenantId == viewer.BrokerageId)
                        || db.VisibilityGrants.IgnoreQueryFilters().Any(g =>
                            g.TenantId == u.Project.TenantId && g.TargetKind == VisibilityTargetKind.Project
                            && g.TargetId == u.ProjectId && g.BrokerageTenantId == viewer.BrokerageId)))
                    || (u.Project.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess
                        && (viewer.IsPlatformVip || (u.Project.EarlyAccessEndsAtUtc != null && u.Project.EarlyAccessEndsAtUtc <= now)))));
}

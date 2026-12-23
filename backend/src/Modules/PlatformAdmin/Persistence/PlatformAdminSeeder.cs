using Microsoft.EntityFrameworkCore;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using P = Platform.Shared.Security.PlatformPermissions.PlatformAdmin;

namespace Platform.Modules.PlatformAdmin.Persistence;

/// <summary>
/// Idempotently seeds the 7 starter Platform Administration roles in [adm].[PlatformAdminRoles].
/// Strictly restricted to PermissionScope.Platform permissions (BR-06 commercial neutrality).
/// </summary>
public static class PlatformAdminSeeder
{
    private sealed record SeedRoleSpec(string Name, string Description, bool IsSuperAdmin, IReadOnlyList<string> Permissions);

    private static readonly IReadOnlyList<string> AllPlatformPerms =
        PlatformPermissions.GetForCompanyType(CompanyType.Platform).Select(x => x.Key).ToList();

    private static readonly IReadOnlyList<SeedRoleSpec> DefaultRoles =
    [
        new("Super Admin", "Full platform governance access (strictly excludes company commercial decisions per BR-06).", true, AllPlatformPerms),
        new("Platform Admin", "Manages companies, communities, moderation, Launch Boost campaigns, and platform settings.", false,
            AllPlatformPerms.Where(p => p != P.RolesManage).ToList()),
        new("Company Verification Admin", "Reviews company documents (Commercial Register, Tax Card, GOEIC) and approves/rejects applications.", false,
        [
            P.CompaniesView, P.CompaniesVerify, P.CompaniesApprove, P.CompaniesReject, P.CompaniesSuspend, P.AnalyticsView, P.AuditView
        ]),
        new("Community Manager", "Creates and manages real estate communities and pinned posts.", false,
        [
            P.CompaniesView, P.CommunitiesView, P.CommunitiesCreate, P.CommunitiesEdit, P.CommunitiesDelete, P.CommunitiesPin,
            P.PostsView, P.CampaignsView, P.AnalyticsView
        ]),
        new("Content Moderator", "Reviews and moderates violating posts and manages platform announcements.", false,
        [
            P.CompaniesView, P.CommunitiesView, P.CommunitiesPin, P.PostsView, P.PostsModerateDelete, P.AnnouncementsManage, P.ProjectsHide
        ]),
        new("Campaign Manager", "Creates, schedules, activates, and monitors Sponsored Launch Boost campaigns & Anti-Spam limits.", false,
        [
            P.CompaniesView, P.CommunitiesView, P.CommunitiesPin, P.PostsView,
            P.CampaignsView, P.CampaignsCreate, P.CampaignsEdit, P.CampaignsActivateStop, P.CampaignsAnalyticsView, P.CampaignsAntiSpamManage,
            P.AnalyticsView
        ]),
        new("Support Admin", "Monitors system health, background jobs, logs, and replays failed webhooks.", false,
        [
            P.CompaniesView, P.CommunitiesView, P.PostsView, P.CampaignsView, P.AnalyticsView,
            P.WebhooksDlqManage, P.JobsView, P.LogsView, P.AuditView, P.SupportManage
        ])
    ];

    public static async Task SeedDefaultRolesAsync(PlatformAdminDbContext db, CancellationToken ct = default)
    {
        var existingNames = await db.PlatformAdminRoles
            .AsNoTracking()
            .Select(r => r.NormalizedName)
            .ToListAsync(ct);

        var existingSet = existingNames.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var addedAny = false;

        foreach (var spec in DefaultRoles)
        {
            var normalized = PlatformAdminRole.NormalizeKey(spec.Name);
            if (existingSet.Contains(normalized))
            {
                continue;
            }

            db.PlatformAdminRoles.Add(PlatformAdminRole.Create(
                spec.Name,
                spec.Description,
                isSystemRole: true,
                isSuperAdmin: spec.IsSuperAdmin,
                spec.Permissions));
            addedAny = true;
        }

        if (addedAny)
        {
            await db.SaveChangesAsync(ct);
        }
    }
}

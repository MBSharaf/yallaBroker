using Platform.Modules.Marketplace.Domain;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.UnitTests;

public sealed class PlatformAdminDomainTests
{
    [Fact]
    public void PlatformAdminRole_ShouldNormalizeName_AndProtectSuperAdminFromEdits()
    {
        var superAdmin = PlatformAdminRole.Create(
            "Super Admin",
            "Full platform governance.",
            isSystemRole: true,
            isSuperAdmin: true,
            [PlatformPermissions.PlatformAdmin.AnalyticsView, PlatformPermissions.PlatformAdmin.AuditView]);

        superAdmin.NormalizedName.ShouldBe("SUPERADMIN");
        superAdmin.Permissions.Count.ShouldBe(2);

        Should.Throw<InvalidOperationException>(() =>
            superAdmin.Update("Renamed", "Updated", [PlatformPermissions.PlatformAdmin.AnalyticsView]));

        var custom = PlatformAdminRole.Create(
            "Launch Ops",
            "Manages Launch Boost campaigns.",
            isSystemRole: false,
            isSuperAdmin: false,
            [PlatformPermissions.PlatformAdmin.CampaignsView, PlatformPermissions.PlatformAdmin.CampaignsView]);

        custom.Permissions.Count.ShouldBe(1);
        custom.Update("Launch Boost Manager", "Updated desc",
        [
            PlatformPermissions.PlatformAdmin.CampaignsView,
            PlatformPermissions.PlatformAdmin.CampaignsCreate
        ]);
        custom.Name.ShouldBe("Launch Boost Manager");
        custom.NormalizedName.ShouldBe("LAUNCHBOOSTMANAGER");
        custom.Permissions.Count.ShouldBe(2);
    }

    [Fact]
    public void PlatformAnnouncement_ShouldValidateDateRange_AndTrackBroadcasts()
    {
        var now = new DateTime(2026, 12, 21, 12, 0, 0, DateTimeKind.Utc);

        Should.Throw<ArgumentException>(() => PlatformAnnouncement.Create(
            "Maintenance",
            "صيانة",
            "Scheduled window",
            "نافذة صيانة",
            AnnouncementAudience.All,
            AnnouncementSeverity.Maintenance,
            startsAtUtc: now.AddHours(2),
            endsAtUtc: now.AddHours(1),
            isActive: true,
            adminUserId: Guid.NewGuid()));

        var announcement = PlatformAnnouncement.Create(
            "System Upgrade",
            "ترقية النظام",
            "New features live",
            "مزايا جديدة",
            AnnouncementAudience.Brokerages,
            AnnouncementSeverity.Important,
            startsAtUtc: now,
            endsAtUtc: now.AddDays(3),
            isActive: true,
            adminUserId: Guid.NewGuid());

        announcement.RecordBroadcast(42);
        announcement.BroadcastRecipientCount.ShouldBe(42);
    }

    [Fact]
    public void SponsoredCampaign_UpdateDetails_ShouldRejectEndedOrInvalidSchedule()
    {
        var now = new DateTime(2026, 12, 21, 12, 0, 0, DateTimeKind.Utc);
        var campaign = SponsoredCampaign.Create(
            Guid.NewGuid(),
            SponsoredTargetType.Project,
            Guid.NewGuid(),
            pinnedPostId: null,
            targetCommunityId: null,
            badgeLabelEn: "Featured",
            badgeLabelAr: "مميز",
            startsAtUtc: now,
            endsAtUtc: now.AddDays(7),
            adminUserId: Guid.NewGuid());

        Should.Throw<ArgumentException>(() => campaign.UpdateDetails(
            null, null, "Featured", "مميز", now.AddDays(5), now.AddDays(4)));

        campaign.UpdateDetails(null, null, "Launch Special", "إطلاق حصري", now, now.AddDays(14));
        campaign.BadgeLabelEn.ShouldBe("Launch Special");
        campaign.BadgeLabelAr.ShouldBe("إطلاق حصري");

        campaign.End();
        Should.Throw<InvalidOperationException>(() => campaign.UpdateDetails(
            null, null, "Edited After End", "تعديل", now, now.AddDays(20)));
    }

    [Fact]
    public void PlatformPermissions_BR06_PlatformScopeMustNeverIncludeCompanyCommercialKeys()
    {
        var platformKeys = PlatformPermissions.GetForCompanyType(CompanyType.Platform)
            .Select(p => p.Key)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        platformKeys.ShouldNotContain(PlatformPermissions.Commissions.PlansManage);
        platformKeys.ShouldNotContain(PlatformPermissions.Commissions.Approve);
        platformKeys.ShouldNotContain(PlatformPermissions.Commissions.PaymentsManage);
        platformKeys.ShouldNotContain(PlatformPermissions.Deals.StatusManage);
        platformKeys.ShouldNotContain(PlatformPermissions.Leads.Approve);
        platformKeys.ShouldNotContain(PlatformPermissions.Units.PriceEdit);
        platformKeys.ShouldNotContain(PlatformPermissions.Units.StatusEdit);

        PlatformPermissions.IsValidForCompanyType(PlatformPermissions.Commissions.PlansManage, CompanyType.Platform).ShouldBeFalse();
        PlatformPermissions.IsValidForCompanyType(PlatformPermissions.Deals.StatusManage, CompanyType.Platform).ShouldBeFalse();
        PlatformPermissions.IsValidForCompanyType(PlatformPermissions.PlatformAdmin.CampaignsCreate, CompanyType.Platform).ShouldBeTrue();
    }
}

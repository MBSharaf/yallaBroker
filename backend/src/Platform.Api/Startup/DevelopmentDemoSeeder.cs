using Microsoft.EntityFrameworkCore;
using Platform.Modules.Billing.Application;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Api.Startup;

/// <summary>
/// TEMPORARY DEVELOPMENT/DEMO DATA SEEDER (runs ONLY when ASPNETCORE_ENVIRONMENT=Development AND DEMO_SEED=true).
/// Delete this file (or keep DEMO_SEED unset) before deploying to production.
/// </summary>
internal static class DevelopmentDemoSeeder
{
    private const string DemoPassword = "Demo@YallaBroker2026!";

    public static async Task SeedAsync(IServiceProvider services, ILogger logger)
    {
        var identityDb = services.GetRequiredService<IdentityDbContext>();
        if (await identityDb.Companies.AnyAsync(c => c.CommercialRegisterNo == "CR-EG-DEMO-DEV-01"))
        {
            return;
        }

        var hasher = services.GetRequiredService<IPasswordHashingService>();
        var provisioner = services.GetRequiredService<ICompanyWorkspaceProvisioner>();
        var catalogDb = services.GetRequiredService<CatalogDbContext>();
        var clock = services.GetRequiredService<IDateTimeProvider>();
        var now = clock.UtcNow;

        var adminId = await identityDb.Users
            .Where(u => u.IsPlatformUser)
            .Select(u => u.Id)
            .FirstOrDefaultAsync();
        if (adminId == Guid.Empty)
        {
            adminId = Guid.CreateVersion7();
        }

        // 1. Approved Developer: Palm Crest Developments
        var devCompany = Company.Register(
            "Palm Crest Developments", "Palm Crest Real Estate Development S.A.E.",
            CompanyType.Developer, "EG", "CR-EG-DEMO-DEV-01", "TX-401-220-889", null,
            "sales@palmcrest.demo.eg", "+201001112233", "Fifth Settlement, New Cairo, Egypt", "Karim El-Masry");
        devCompany.Approve(adminId, now);
        identityDb.Companies.Add(devCompany);

        var devOwner = User.CreateCompanyOwner(devCompany.Id, "developer@demo.yallabroker.eg", "Karim El-Masry", "+201001112233", hasher.HashPassword(DemoPassword));
        devOwner.ConfirmEmail();
        identityDb.Users.Add(devOwner);

        // 2. Approved VIP Brokerage: Nile Horizon Properties (GOEIC Verified + Platform VIP)
        var vipBrokerage = Company.Register(
            "Nile Horizon Properties", "Nile Horizon Real Estate Brokerage LLC",
            CompanyType.Brokerage, "EG", "CR-EG-DEMO-BRK-01", "TX-502-881-310", "GOEIC-2026-4410",
            "brokers@nilehorizon.demo.eg", "+201112223344", "Sheikh Zayed, Giza, Egypt", "Salma Mansour");
        vipBrokerage.Approve(adminId, now);
        vipBrokerage.SetPlatformVip(true);
        identityDb.Companies.Add(vipBrokerage);

        var vipBrokerOwner = User.CreateCompanyOwner(vipBrokerage.Id, "broker.vip@demo.yallabroker.eg", "Salma Mansour", "+201112223344", hasher.HashPassword(DemoPassword));
        vipBrokerOwner.ConfirmEmail();
        identityDb.Users.Add(vipBrokerOwner);

        // 3. Approved Standard Brokerage: Cairo Key Realty
        var stdBrokerage = Company.Register(
            "Cairo Key Realty", "Cairo Key Real Estate Marketing LLC",
            CompanyType.Brokerage, "EG", "CR-EG-DEMO-BRK-02", "TX-509-112-644", "GOEIC-2026-7182",
            "info@cairokey.demo.eg", "+201223334455", "Maadi, Cairo, Egypt", "Omar Fawzy");
        stdBrokerage.Approve(adminId, now);
        identityDb.Companies.Add(stdBrokerage);

        var stdBrokerOwner = User.CreateCompanyOwner(stdBrokerage.Id, "broker@demo.yallabroker.eg", "Omar Fawzy", "+201223334455", hasher.HashPassword(DemoPassword));
        stdBrokerOwner.ConfirmEmail();
        identityDb.Users.Add(stdBrokerOwner);

        // 4. Pending Brokerage in Verification Queue for Admin demo
        var pendingBrokerage = Company.Register(
            "Red Sea Prime Brokers", "Red Sea Prime Real Estate Marketing S.A.E.",
            CompanyType.Brokerage, "EG", "CR-EG-DEMO-BRK-03", "TX-615-300-198", "GOEIC-2026-9901",
            "onboarding@redseaprime.demo.eg", "+201554443322", "New Administrative Capital, Egypt", "Nadia Hassan");
        identityDb.Companies.Add(pendingBrokerage);

        var pendingOwner = User.CreateCompanyOwner(pendingBrokerage.Id, "pending@demo.yallabroker.eg", "Nadia Hassan", "+201554443322", hasher.HashPassword(DemoPassword));
        pendingOwner.ConfirmEmail();
        identityDb.Users.Add(pendingOwner);

        await identityDb.SaveChangesAsync();

        await provisioner.ProvisionCompanyDefaultsAsync(devCompany.Id, CompanyType.Developer, devOwner.Id, devOwner.FullName, devOwner.Email, devOwner.PhoneNumber);
        await provisioner.ProvisionCompanyDefaultsAsync(vipBrokerage.Id, CompanyType.Brokerage, vipBrokerOwner.Id, vipBrokerOwner.FullName, vipBrokerOwner.Email, vipBrokerOwner.PhoneNumber);
        await provisioner.ProvisionCompanyDefaultsAsync(stdBrokerage.Id, CompanyType.Brokerage, stdBrokerOwner.Id, stdBrokerOwner.FullName, stdBrokerOwner.Email, stdBrokerOwner.PhoneNumber);

        // Without a plan the demo developer would stop after a few days.
        await services.GetRequiredService<IAdminCompanyBillingService>()
            .GrantPlanAsync(devCompany.Id, new GrantPlanRequest("DEV_GROWTH", 12, "Demo data"));

        // 5. Developer Profile, Projects, Units, Dual VIP Partners, Grants, Posts & Offers
        var profile = CompanyProfile.Create(devCompany.Id);
        profile.Update(
            "Leading Egyptian developer delivering integrated residential & coastal communities across New Cairo, Sheikh Zayed and Ras El Hekma.",
            "https://palmcrest.demo.eg", "+201001112233", "sales@palmcrest.demo.eg");
        catalogDb.CompanyProfiles.Add(profile);

        var p1 = Project.Create(devCompany.Id, new ProjectDetails(
            "Palm Crest East", ProjectType.Residential, "Cairo", "New Cairo",
            "Gated residential compound spanning 140 feddans with central park, clubhouse, and smart infrastructure.",
            "Clubhouse, Lagoons, International School, Commercial Strip, 24/7 Security",
            new DateOnly(2028, 12, 1), 10m, 8));
        p1.SetStatus(ProjectStatus.Published);

        var p2 = Project.Create(devCompany.Id, new ProjectDetails(
            "Sidi Cove Ras El Hekma", ProjectType.Coastal, "Matrouh", "North Coast",
            "Direct beachfront summer chalets & standalone villas on crystal lagoons.",
            "Private Beach, Marina, Boutique Hotel, Beach Club",
            new DateOnly(2029, 6, 1), 5m, 9));
        p2.SetStatus(ProjectStatus.Published);

        var p3 = Project.Create(devCompany.Id, new ProjectDetails(
            "Crest Business Hub", ProjectType.Administrative, "Giza", "Sheikh Zayed",
            "Grade-A smart administrative offices and medical clinics directly on Waslet Dahshur.",
            "Underground Parking, Conference Halls, Smart Access",
            new DateOnly(2028, 3, 1), 15m, 7));
        p3.SetStatus(ProjectStatus.Published);
        p3.SetVisibility(VisibilityMode.SummaryOnly, null);

        catalogDb.Projects.AddRange(p1, p2, p3);

        var u1 = Unit.Create(devCompany.Id, p1.Id, new UnitDetails("PC-A101", UnitType.Apartment, 165m, 3, 3, "2nd", "Central Park", "Semi-Finished", 790_000m, "Corner 3BR overlooking lagoon"), 7_900_000m);
        var u2 = Unit.Create(devCompany.Id, p1.Id, new UnitDetails("PC-V12", UnitType.Villa, 320m, 5, 5, "Ground+1", "Lagoon Front", "Core & Shell", 2_450_000m, "Signature standalone villa"), 24_500_000m);
        u2.SetVisibility(VisibilityMode.MyVipPartnersOnly, null);
        var u3 = Unit.Create(devCompany.Id, p1.Id, new UnitDetails("PC-PH04", UnitType.Penthouse, 240m, 4, 4, "4th+Roof", "Panoramic Park", "Fully Finished", 1_420_000m, "Prime penthouse with private roof terrace"), 14_200_000m);
        u3.SetVisibility(VisibilityMode.PlatformVipEarlyAccess, now.AddHours(48));
        var u4 = Unit.Create(devCompany.Id, p1.Id, new UnitDetails("PC-A205", UnitType.Apartment, 140m, 2, 2, "3rd", "Garden", "Semi-Finished", 640_000m, "Garden-view 2BR"), 6_400_000m, UnitStatus.Reserved);
        var u5 = Unit.Create(devCompany.Id, p2.Id, new UnitDetails("SC-CH09", UnitType.Chalet, 115m, 2, 2, "1st", "Sea & Lagoon", "Fully Finished + ACs", 525_000m, "Direct sea view summer chalet"), 10_500_000m);
        var u6 = Unit.Create(devCompany.Id, p3.Id, new UnitDetails("CB-O301", UnitType.Office, 95m, null, 1, "3rd", "Main Axis", "Fully Finished", 1_380_000m, "Executive corner office"), 9_200_000m);

        catalogDb.Units.AddRange(u1, u2, u3, u4, u5, u6);
        catalogDb.UnitPriceHistory.Add(new UnitPriceChange
        {
            TenantId = devCompany.Id, UnitId = u1.Id, OldPrice = 7_500_000m, NewPrice = 7_900_000m,
            Source = ChangeSource.Import, ChangedByUserId = devOwner.Id, ChangedAtUtc = now.AddHours(-6)
        });
        catalogDb.UnitStatusHistory.Add(new UnitStatusChange
        {
            TenantId = devCompany.Id, UnitId = u4.Id, OldStatus = UnitStatus.Available, NewStatus = UnitStatus.Reserved,
            Source = ChangeSource.Manual, ChangedByUserId = devOwner.Id, ChangedAtUtc = now.AddHours(-3)
        });

        catalogDb.VipPartners.Add(new VipPartner { TenantId = devCompany.Id, BrokerageTenantId = vipBrokerage.Id, AddedAtUtc = now.AddDays(-2) });
        catalogDb.VisibilityGrants.Add(new VisibilityGrant
        {
            TenantId = devCompany.Id, TargetKind = VisibilityTargetKind.Unit, TargetId = u2.Id, BrokerageTenantId = vipBrokerage.Id, GrantedAtUtc = now.AddDays(-1)
        });

        var post1 = Post.Create(devCompany.Id, new PostDetails(
            "Phase 2 Launch — Palm Crest East",
            "New lagoon-front apartments and penthouses released with 10% down payment over 8 years. Instant availability updated.",
            PostType.NewProject, p1.Id, null));
        post1.SetStatus(PostStatus.Published, null, now.AddHours(-12));

        var post2 = Post.Create(devCompany.Id, new PostDetails(
            "VIP Early Access — Penthouse PC-PH04",
            "Exclusive 48-hour window for Platform VIP brokerages before public release.",
            PostType.SpecialOffer, p1.Id, u3.Id));
        post2.SetStatus(PostStatus.Published, null, now.AddHours(-2));
        post2.SetVisibility(VisibilityMode.PlatformVipEarlyAccess, now.AddHours(48));
        catalogDb.Posts.AddRange(post1, post2);

        catalogDb.UnitOffers.Add(UnitOffer.Create(devCompany.Id, p1.Id, u1.Id, new UnitOfferDetails(
            "Launch 5% Cash-Flow Discount", "5% launch discount for reservations signed this month.",
            5m, null, 7_505_000m, now.AddDays(-1), now.AddDays(14))));

        await catalogDb.SaveChangesAsync();
        logger.LogInformation("Seeded temporary Development demo data (developer@demo.yallabroker.eg / broker.vip@demo.yallabroker.eg)");
    }
}

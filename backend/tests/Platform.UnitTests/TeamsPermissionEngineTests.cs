using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Infrastructure.Services;
using Platform.Modules.Teams.Application;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.UnitTests;

public sealed class TeamsPermissionEngineTests
{
    [Fact]
    public void PlatformPermissionsCatalog_ShouldStrictlySeparateDeveloperBrokerageAndPlatformScopes()
    {
        // Developer cannot hold Brokerage or Platform keys
        P.IsValidForCompanyType(P.Units.PriceEdit, CompanyType.Developer).ShouldBeTrue();
        P.IsValidForCompanyType(P.Visibility.VipPartnersManage, CompanyType.Developer).ShouldBeTrue();
        P.IsValidForCompanyType(P.Marketplace.View, CompanyType.Developer).ShouldBeFalse();
        P.IsValidForCompanyType(P.PlatformAdmin.CompaniesApprove, CompanyType.Developer).ShouldBeFalse();

        // Brokerage cannot hold Developer or Platform keys
        P.IsValidForCompanyType(P.Marketplace.View, CompanyType.Brokerage).ShouldBeTrue();
        P.IsValidForCompanyType(P.Pipeline.LeadsCreate, CompanyType.Brokerage).ShouldBeTrue();
        P.IsValidForCompanyType(P.Units.PriceEdit, CompanyType.Brokerage).ShouldBeFalse();
        P.IsValidForCompanyType(P.Commissions.PlansManage, CompanyType.Brokerage).ShouldBeFalse();
        P.IsValidForCompanyType(P.PlatformAdmin.CompaniesApprove, CompanyType.Brokerage).ShouldBeFalse();

        // BR-06 Hard Commercial Neutrality: Platform Admin NEVER holds commercial company permissions!
        P.IsValidForCompanyType(P.PlatformAdmin.CompaniesApprove, CompanyType.Platform).ShouldBeTrue();
        P.IsValidForCompanyType(P.Leads.Approve, CompanyType.Platform).ShouldBeFalse();
        P.IsValidForCompanyType(P.Deals.StatusManage, CompanyType.Platform).ShouldBeFalse();
        P.IsValidForCompanyType(P.Commissions.PlansManage, CompanyType.Platform).ShouldBeFalse();
        P.IsValidForCompanyType(P.Units.PriceEdit, CompanyType.Platform).ShouldBeFalse();
    }

    [Fact]
    public void DefaultRoleTemplates_ShouldContainAll22StarterRolesWithValidScopedPermissions()
    {
        DefaultRoleTemplates.DeveloperRoles.Count.ShouldBe(9);
        DefaultRoleTemplates.BrokerageRoles.Count.ShouldBe(7);
        DefaultRoleTemplates.PlatformAdminRoles.Count.ShouldBe(6);

        foreach (var role in DefaultRoleTemplates.DeveloperRoles)
        {
            role.Permissions.ShouldAllBe(k => P.IsValidForCompanyType(k, CompanyType.Developer));
        }

        foreach (var role in DefaultRoleTemplates.BrokerageRoles)
        {
            role.Permissions.ShouldAllBe(k => P.IsValidForCompanyType(k, CompanyType.Brokerage));
        }

        foreach (var role in DefaultRoleTemplates.PlatformAdminRoles)
        {
            role.Permissions.ShouldAllBe(k => P.IsValidForCompanyType(k, CompanyType.Platform));
        }
    }

    [Fact]
    public async Task PermissionEvaluator_ShouldComputeRoleUnionPlusGrantsMinusDeniesFormula()
    {
        await using var conn = new SqliteConnection("DataSource=:memory:");
        await conn.OpenAsync();

        var tenantId = Guid.CreateVersion7();
        var userId = Guid.CreateVersion7();
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(tenantId, CompanyType.Developer, false, userId, ActorType.CompanyEmployee);

        var options = new DbContextOptionsBuilder<TeamsDbContext>()
            .UseSqlite(conn)
            .AddInterceptors(new AuditAndSoftDeleteInterceptor(ctx, new SystemDateTimeProvider(TimeProvider.System)))
            .Options;

        await using var db = new TeamsDbContext(options, ctx);
        await db.Database.EnsureCreatedAsync();

        var roleA = Role.Create(tenantId, CompanyType.Developer, "Role A", "Desc", false);
        var roleB = Role.Create(tenantId, CompanyType.Developer, "Role B", "Desc", false);
        db.Roles.AddRange(roleA, roleB);
        db.RolePermissions.AddRange(
            RolePermission.Create(roleA.Id, tenantId, P.Projects.View),
            RolePermission.Create(roleA.Id, tenantId, P.Units.View),
            RolePermission.Create(roleB.Id, tenantId, P.Posts.View));

        var member = CompanyMembership.Create(tenantId, userId, "agent@dev.eg", "Agent", null, "Sales", null, DataScope.Own, false, DateTime.UtcNow);
        db.CompanyMemberships.Add(member);
        db.MembershipRoles.AddRange(
            MembershipRole.Create(tenantId, member.Id, roleA.Id),
            MembershipRole.Create(tenantId, member.Id, roleB.Id));

        // Grant reports.view (+), Deny posts.view (-)
        db.UserPermissionOverrides.AddRange(
            UserPermissionOverride.Create(tenantId, member.Id, P.Reports.View, isGranted: true, "Special grant"),
            UserPermissionOverride.Create(tenantId, member.Id, P.Posts.View, isGranted: false, "Restricted"));

        await db.SaveChangesAsync();

        var evaluator = new PermissionEvaluator(db, userAccounts: null!) /* only the platform-admin path reads accounts */;
        var effective = await evaluator.GetEffectivePermissionsAsync(userId, tenantId, ActorType.CompanyEmployee, CompanyType.Developer);

        effective.ShouldNotBeNull();
        effective.Has(P.Projects.View).ShouldBeTrue();
        effective.Has(P.Units.View).ShouldBeTrue();
        effective.Has(P.Reports.View).ShouldBeTrue();  // Granted via individual override!
        effective.Has(P.Posts.View).ShouldBeFalse();   // Denied via explicit override!
        effective.Has(P.Commissions.Approve).ShouldBeFalse();
    }
}

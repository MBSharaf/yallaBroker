using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Security;
using Platform.Modules.Teams.Application;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using Shouldly;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.UnitTests;

public sealed class AccessCacheTests
{
    private static readonly Guid Owner = Guid.NewGuid();
    private static readonly Guid Key = Guid.NewGuid();

    [Fact]
    public async Task AnAnswerIsKept_UntilItsOwnerChanges()
    {
        using var cache = new AccessCache(TimeSpan.FromMinutes(1));
        var loads = 0;
        Task<string?> Load() => Task.FromResult<string?>($"answer {++loads}");

        (await cache.GetAsync("kind", Owner, Key, Load)).ShouldBe("answer 1");
        (await cache.GetAsync("kind", Owner, Key, Load)).ShouldBe("answer 1");

        cache.Remove("kind", Guid.NewGuid());
        (await cache.GetAsync("kind", Owner, Key, Load)).ShouldBe("answer 1");

        cache.Remove("kind", Owner);
        (await cache.GetAsync("kind", Owner, Key, Load)).ShouldBe("answer 2");
    }

    [Fact]
    public async Task AnAnswerReadWhileItsOwnerChanges_IsNotUsedAgain()
    {
        using var cache = new AccessCache(TimeSpan.FromMinutes(1));
        await cache.GetAsync("kind", Owner, Key, () =>
        {
            cache.Remove("kind", Owner);
            return Task.FromResult<string?>("old");
        });

        (await cache.GetAsync("kind", Owner, Key, () => Task.FromResult<string?>("new"))).ShouldBe("new");
    }

    [Fact]
    public async Task ARefusal_IsAskedAgainEveryTime()
    {
        using var cache = new AccessCache(TimeSpan.FromMinutes(1));
        (await cache.GetAsync("kind", Owner, Key, () => Task.FromResult<string?>(null))).ShouldBeNull();
        (await cache.GetAsync("kind", Owner, Key, () => Task.FromResult<string?>("allowed"))).ShouldBe("allowed");
    }

    [Fact]
    public async Task PermissionsChangeAtOnce_WhenARoleAnOverrideOrAMembershipIsSaved()
    {
        await using var connection = new SqliteConnection("DataSource=:memory:");
        await connection.OpenAsync();
        using var cache = new AccessCache(TimeSpan.FromHours(1));
        var tenantId = Guid.CreateVersion7();
        var userId = Guid.CreateVersion7();
        var context = new TenantContext();
        context.SetAuthenticatedContext(tenantId, CompanyType.Developer, false, userId, ActorType.CompanyEmployee);
        await using var db = new TeamsDbContext(
            new DbContextOptionsBuilder<TeamsDbContext>().UseSqlite(connection).AddInterceptors(PermissionEvaluator.CreateInvalidator(cache)).Options, context);
        await db.Database.EnsureCreatedAsync();

        var role = Role.Create(tenantId, CompanyType.Developer, "Agent", "Desc", false);
        var member = CompanyMembership.Create(tenantId, userId, "agent@dev.eg", "Agent", null, "Sales", null, DataScope.Own, false, DateTime.UtcNow);
        db.Roles.Add(role);
        db.RolePermissions.Add(RolePermission.Create(role.Id, tenantId, P.Units.View));
        db.CompanyMemberships.Add(member);
        db.MembershipRoles.Add(MembershipRole.Create(tenantId, member.Id, role.Id));
        await db.SaveChangesAsync();

        var evaluator = new PermissionEvaluator(db, userAccounts: null!, platformAdminRoles: null, cache);
        Task<bool> MayAsync(string permission)
            => evaluator.HasPermissionAsync(userId, tenantId, ActorType.CompanyEmployee, CompanyType.Developer, permission);

        (await MayAsync(P.Units.View)).ShouldBeTrue();
        (await MayAsync(P.Posts.View)).ShouldBeFalse();

        db.RolePermissions.Add(RolePermission.Create(role.Id, tenantId, P.Posts.View));
        await db.SaveChangesAsync();
        (await MayAsync(P.Posts.View)).ShouldBeTrue();

        db.UserPermissionOverrides.Add(UserPermissionOverride.Create(tenantId, member.Id, P.Units.View, isGranted: false, "Restricted"));
        await db.SaveChangesAsync();
        (await MayAsync(P.Units.View)).ShouldBeFalse();

        db.Entry(member).Property(m => m.Status).CurrentValue = MembershipStatus.Deactivated;
        await db.SaveChangesAsync();
        (await MayAsync(P.Posts.View)).ShouldBeFalse();
    }
}

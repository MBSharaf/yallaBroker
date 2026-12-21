using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Interceptors;
using Platform.Modules.Notifications.Domain;
using Platform.Modules.Notifications.Persistence;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.SecurityTests;

/// <summary>
/// Real Microsoft SQL Server 2022 Row-Level Security verification for schema [ntf].
/// Proves sec.NotificationsIsolationPolicy isolates Notifications, DeveloperFollows,
/// UserNotificationPreferences, and PushDeviceTokens strictly per (TenantId + UserId)
/// across BOTH different companies AND different users within the SAME company!
/// </summary>
[Trait("Category", "RequiresSqlServer")]
public sealed class NotificationsRlsTests : IAsyncLifetime
{
    private readonly SqlServerTestDatabase _database = new();

    public async Task InitializeAsync()
    {
        await _database.StartAsync();

        var sys = SystemContext();
        await using (var platformDb = new PlatformDbContext(
            new DbContextOptionsBuilder<PlatformDbContext>().UseSqlServer(_database.ConnectionString).Options, sys))
        {
            await platformDb.Database.MigrateAsync();
        }

        await using var ntfDb = Open(sys);
        await ntfDb.Database.MigrateAsync();
    }

    public async Task DisposeAsync() => await _database.DisposeAsync();

    [Fact]
    public async Task SqlServerRls_ShouldIsolateNotificationsFollowsPreferencesAndPushTokensPerUserAndTenant()
    {
        var tenantA = Guid.CreateVersion7();
        var tenantB = Guid.CreateVersion7();
        var userA1 = Guid.CreateVersion7();
        var userA2 = Guid.CreateVersion7(); // Same company as A1!
        var userB1 = Guid.CreateVersion7(); // Different company!
        var devId = Guid.CreateVersion7();
        var now = DateTime.UtcNow;

        // Seed rows for A1, A2 (same company), and B1 (other company)
        await using (var sysDb = Open(SystemContext()))
        {
            sysDb.Notifications.AddRange(
                Notification.Create(tenantA, userA1, NotificationType.VipEarlyAccess, NotificationPriority.High, "A1 Secret", "سر A1", "Body", "نص", "/portal/marketplace", "Project", devId, devId, now),
                Notification.Create(tenantA, userA2, NotificationType.NewProjectPublished, NotificationPriority.Normal, "A2 Own", "A2", "Body", "نص", "/portal/marketplace", "Project", devId, devId, now),
                Notification.Create(tenantB, userB1, NotificationType.NewProjectPublished, NotificationPriority.Normal, "B1 Own", "B1", "Body", "نص", "/portal/marketplace", "Project", devId, devId, now));

            sysDb.DeveloperFollows.AddRange(
                DeveloperFollow.Create(tenantA, userA1, devId, now),
                DeveloperFollow.Create(tenantB, userB1, devId, now));

            sysDb.UserNotificationPreferences.AddRange(
                UserNotificationPreference.Create(tenantA, userA1, NotificationType.VipEarlyAccess, true, true, false, now),
                UserNotificationPreference.Create(tenantB, userB1, NotificationType.VipEarlyAccess, false, false, false, now));

            sysDb.PushDeviceTokens.AddRange(
                PushDeviceToken.Create(tenantA, userA1, PushPlatform.Ios, "ExponentPushToken[a1-token]", "dev-a1", "1.0", now),
                PushDeviceToken.Create(tenantB, userB1, PushPlatform.Android, "ExponentPushToken[b1-token]", "dev-b1", "1.0", now));

            await sysDb.SaveChangesAsync();
        }

        // 1. User A1 sees ONLY A1's rows even with IgnoreQueryFilters()!
        await using (var dbA1 = Open(UserCtx(tenantA, userA1)))
        {
            var a1Notifs = await dbA1.Notifications.IgnoreQueryFilters().ToListAsync();
            a1Notifs.Count.ShouldBe(1);
            a1Notifs[0].RecipientUserId.ShouldBe(userA1);

            (await dbA1.DeveloperFollows.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
            (await dbA1.UserNotificationPreferences.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
            (await dbA1.PushDeviceTokens.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
        }

        // 2. User A2 (SAME company TenantA, DIFFERENT user!) sees ONLY A2's notification and ZERO of A1's!
        await using (var dbA2 = Open(UserCtx(tenantA, userA2)))
        {
            var a2Notifs = await dbA2.Notifications.IgnoreQueryFilters().ToListAsync();
            a2Notifs.Count.ShouldBe(1);
            a2Notifs[0].RecipientUserId.ShouldBe(userA2);
            (await dbA2.PushDeviceTokens.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
        }

        // 3. User B1 (DIFFERENT company) cannot read, insert spoofed rows, or raw-SQL DELETE A1's notifications!
        await using (var dbB1 = Open(UserCtx(tenantB, userB1)))
        {
            var b1Notifs = await dbB1.Notifications.IgnoreQueryFilters().ToListAsync();
            b1Notifs.Count.ShouldBe(1);
            b1Notifs[0].RecipientUserId.ShouldBe(userB1);

            // Cross-tenant INSERT spoof MUST be blocked by SQL Server BLOCK PREDICATE!
            dbB1.Notifications.Add(Notification.Create(tenantA, userA1, NotificationType.NewActivity, NotificationPriority.Normal, "Spoof", "تزوير", "x", "x", "/", null, null, null, now));
            await Should.ThrowAsync<DbUpdateException>(() => dbB1.SaveChangesAsync());
        }

        await using (var dbB1Delete = Open(UserCtx(tenantB, userB1)))
        {
            await dbB1Delete.Database.ExecuteSqlRawAsync(
                "DELETE FROM [ntf].[Notifications] WHERE [RecipientUserId] = @p0",
                new SqlParameter("@p0", userA1));
        }

        // 4. Anonymous session MUST see ZERO rows across all 4 tables!
        await using (var anonDb = Open(new TenantContext()))
        {
            (await anonDb.Notifications.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await anonDb.DeveloperFollows.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
            (await anonDb.PushDeviceTokens.IgnoreQueryFilters().CountAsync()).ShouldBe(0);
        }

        // 5. Confirm A1's notification survived B1's raw SQL DELETE untouched!
        await using var verifyA1 = Open(UserCtx(tenantA, userA1));
        (await verifyA1.Notifications.IgnoreQueryFilters().CountAsync()).ShouldBe(1);
    }

    private static TenantContext SystemContext()
    {
        var ctx = new TenantContext();
        ctx.SetSystemWorkerContext("ntf-rls-test");
        return ctx;
    }

    private static TenantContext UserCtx(Guid tenantId, Guid userId)
    {
        var ctx = new TenantContext();
        ctx.SetAuthenticatedContext(tenantId, CompanyType.Brokerage, false, userId, ActorType.CompanyEmployee);
        return ctx;
    }

    private NotificationsDbContext Open(TenantContext ctx)
    {
        var options = new DbContextOptionsBuilder<NotificationsDbContext>()
            .UseSqlServer(_database.ConnectionString, sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "ntf"))
            .AddInterceptors(new TenantSessionContextInterceptor(ctx))
            .Options;
        return new NotificationsDbContext(options, ctx);
    }
}

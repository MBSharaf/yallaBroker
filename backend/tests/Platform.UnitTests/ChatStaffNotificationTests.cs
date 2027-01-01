using System.Text.Json;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Notifications.Application;
using Platform.Modules.Notifications.Domain;
using Platform.Modules.Notifications.Persistence;
using Platform.Modules.Notifications.Push;
using Platform.Modules.Notifications.Realtime;
using Platform.Modules.Teams.Application;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.UnitTests;

/// <summary>A broker asks for a person: who of the developer's company gets the notification and the push.</summary>
public sealed class ChatStaffNotificationTests : IAsyncLifetime
{
    private static readonly Guid Developer = Guid.CreateVersion7();

    private readonly SqliteConnection _teamsFile = new("DataSource=:memory:");
    private readonly SqliteConnection _notificationsFile = new("DataSource=:memory:");
    private readonly TenantContext _tenant = new();
    private readonly FakeExpo _clock = new();
    private readonly RecordingSender _pushes = new();
    private TeamsDbContext _teams = null!;
    private NotificationsDbContext _notifications = null!;

    public async Task InitializeAsync()
    {
        await _teamsFile.OpenAsync();
        await _notificationsFile.OpenAsync();
        _tenant.SetSystemWorkerContext("test");
        _teams = new TeamsDbContext(new DbContextOptionsBuilder<TeamsDbContext>().UseSqlite(_teamsFile).Options, _tenant);
        _notifications = new NotificationsDbContext(new DbContextOptionsBuilder<NotificationsDbContext>().UseSqlite(_notificationsFile).Options, _tenant);
        await _teams.Database.EnsureCreatedAsync();
        await _notifications.Database.EnsureCreatedAsync();
    }

    public async Task DisposeAsync()
    {
        await _teams.DisposeAsync();
        await _notifications.DisposeAsync();
        await _teamsFile.DisposeAsync();
        await _notificationsFile.DisposeAsync();
    }

    [Fact]
    public async Task Escalation_ReachesEveryPermittedEmployeeOnceAndNobodyElse()
    {
        var owner = await EmployeeAsync(isOwner: true);
        var agent = await EmployeeAsync(PlatformPermissions.Chat.View, PlatformPermissions.Chat.Takeover);
        var accountant = await EmployeeAsync("commissions.view");
        var muted = await EmployeeAsync(PlatformPermissions.Chat.View);
        var left = await EmployeeAsync(PlatformPermissions.Chat.View);
        (await _teams.CompanyMemberships.SingleAsync(m => m.UserId == left)).Deactivate();
        await _teams.SaveChangesAsync();
        _notifications.UserNotificationPreferences.Add(UserNotificationPreference.Create(
            Developer, muted, NotificationType.NewChatMessage, inAppEnabled: true, pushEnabled: false, emailEnabled: false, _clock.UtcNow));
        await _notifications.SaveChangesAsync();

        var first = Escalation();
        await HandleAsync(first);
        // The outbox may deliver the same event twice.
        await HandleAsync(first);

        (await NotifiedAsync()).ShouldBe([owner, agent, muted], ignoreOrder: true);
        _pushes.Sent.Select(p => p.Token).ShouldBe([TokenOf(owner), TokenOf(agent)], ignoreOrder: true);
        _pushes.Sent.ShouldAllBe(p => p.Priority == NotificationPriority.High && p.Type == NotificationType.NewChatMessage);

        // A reminder is an event of its own, so it is not taken for a repeat.
        await HandleAsync(Escalation());
        (await NotifiedAsync()).Count.ShouldBe(6);
        _pushes.Sent.Count.ShouldBe(4);
    }

    [Fact]
    public async Task Push_WhenExpoSaysThePhoneIsGone_StopsUntilItRegistersAgain()
    {
        var owner = await EmployeeAsync(isOwner: true);
        _pushes.Gone.Add(TokenOf(owner));

        await HandleAsync(Escalation());
        await HandleAsync(Escalation());
        _pushes.Sent.Count.ShouldBe(1);

        // The phone registers again after the message. A receipt of the older message must not stop it.
        var sentAtUtc = _clock.UtcNow;
        var device = await _notifications.PushDeviceTokens.SingleAsync();
        await _notifications.Entry(device).ReloadAsync();
        device.ReassignOrRefresh(Developer, owner, PushPlatform.Android, null, null, sentAtUtc.AddMinutes(5));
        await _notifications.SaveChangesAsync();
        await Cleaner().RemoveAsync([TokenOf(owner)], sentAtUtc);

        (await _notifications.PushDeviceTokens.AsNoTracking().SingleAsync()).IsActive.ShouldBeTrue();
    }

    [Fact]
    public async Task Push_WhenPhoneWasQuietAsLongAsASessionLives_IsNotSent()
    {
        await EmployeeAsync(isOwner: true);

        _clock.UtcNow = _clock.UtcNow.AddDays(29);
        await HandleAsync(Escalation());
        _pushes.Sent.Count.ShouldBe(1);

        // Signed out while it was offline, or never opened again. The notification still waits in the app.
        _clock.UtcNow = _clock.UtcNow.AddDays(2);
        await HandleAsync(Escalation());
        _pushes.Sent.Count.ShouldBe(1);
        (await NotifiedAsync()).Count.ShouldBe(2);
    }

    [Theory]
    [InlineData(3, true)]
    [InlineData(5, false)]
    public async Task Push_WhenCompanyIsSuspended_StopsForAllItsPhones(byte newStatus, bool stillSends)
    {
        await EmployeeAsync(isOwner: true);

        await new CompanySuspensionPushHandler(Cleaner())
            .HandleAsync(JsonSerializer.Serialize(new { eventId = Guid.NewGuid(), companyId = Developer, newStatus }));

        (await _notifications.PushDeviceTokens.AsNoTracking().SingleAsync()).IsActive.ShouldBe(stillSends);
    }

    private static string TokenOf(Guid userId) => $"ExponentPushToken[{userId:N}]";

    private static ChatNotificationOutboxPayload Escalation() => new(
        Guid.CreateVersion7(), DateTime.UtcNow, Guid.CreateVersion7(), Developer, Guid.CreateVersion7(),
        TargetUserId: null, NotifyDeveloperSupportTeam: true, IsHumanReply: false, IsHighPriority: true,
        "Human Takeover Requested", "بروكر عايز يكلم موظف", "Please call", "كلمني", "/portal/chat/1");

    private PushTokenCleaner Cleaner() => new(_notifications, _tenant, _clock);

    private Task HandleAsync(ChatNotificationOutboxPayload payload)
    {
        var engine = new NotificationDispatchEngine(
            _notifications, _tenant, new SilentRealtime(), _pushes, Cleaner(), _clock, _clock.Log.For<NotificationDispatchEngine>());
        var handler = new ChatNotificationOutboxHandler(engine, new DeveloperSupportAudienceReader(_teams, _tenant));
        return handler.HandleAsync(JsonSerializer.Serialize(new { payload }, JsonSerializerOptions.Web));
    }

    private Task<List<Guid>> NotifiedAsync()
        => _notifications.Notifications.AsNoTracking().Where(n => n.TenantId == Developer).Select(n => n.RecipientUserId).ToListAsync();

    private Task<Guid> EmployeeAsync(params string[] permissions) => EmployeeAsync(false, permissions);

    private async Task<Guid> EmployeeAsync(bool isOwner, params string[] permissions)
    {
        var userId = Guid.CreateVersion7();
        var member = CompanyMembership.Create(Developer, userId, $"{userId:N}@example.com", "Employee", null, "Sales", null, DataScope.Own, isOwner, _clock.UtcNow);
        var role = Role.Create(Developer, CompanyType.Developer, $"Role {userId:N}", "Test", isSystemDefault: false);
        _teams.AddRange(member, role, MembershipRole.Create(Developer, member.Id, role.Id));
        _teams.AddRange(permissions.Select(key => RolePermission.Create(role.Id, Developer, key)));
        await _teams.SaveChangesAsync();

        _notifications.PushDeviceTokens.Add(PushDeviceToken.Create(Developer, userId, PushPlatform.Android, TokenOf(userId), null, null, _clock.UtcNow));
        await _notifications.SaveChangesAsync();
        return userId;
    }

    private sealed class RecordingSender : IPushNotificationSender
    {
        public List<PushPayload> Sent { get; } = [];
        public HashSet<string> Gone { get; } = [];

        public Task<PushDispatchSummary> SendBatchAsync(IReadOnlyList<PushPayload> messages, CancellationToken ct = default)
        {
            Sent.AddRange(messages);
            return Task.FromResult(new PushDispatchSummary(messages.Count, messages.Count, messages.Select(m => m.Token).Where(Gone.Contains).ToList()));
        }
    }

    private sealed class SilentRealtime : IRealtimeNotificationPusher
    {
        public Task PushNotificationAsync(Guid userId, NotificationDto notification, int unreadCount, CancellationToken ct = default) => Task.CompletedTask;

        public Task PushUnreadCountAsync(Guid userId, int unreadCount, CancellationToken ct = default) => Task.CompletedTask;
    }
}

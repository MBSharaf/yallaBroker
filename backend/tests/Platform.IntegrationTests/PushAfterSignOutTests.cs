using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Platform.Modules.Identity.Application;
using Platform.Modules.Notifications.Application;
using Platform.Modules.Notifications.Domain;
using Platform.Modules.Notifications.Persistence;
using Platform.Modules.Teams.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>A phone must stop receiving the messages of an account when its session ends, however it ends.</summary>
public sealed class PushAfterSignOutTests(FoundationWebApplicationFactory factory)
    : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    [Fact]
    public async Task Push_WhenTheSessionOfAPhoneEnds_StopsForThatPhoneOnly()
    {
        var company = await CreateApprovedCompanyAsync();
        var (lost, kept) = (await LoginAsync(company.OwnerEmail), await LoginAsync(company.OwnerEmail));
        var (signedOut, lostPhone, keptPhone) = (await PhoneAsync(company.Owner), await PhoneAsync(lost), await PhoneAsync(kept));

        (await company.Owner.PostAsync("/api/v1/auth/logout", null)).IsSuccessStatusCode.ShouldBeTrue();
        var lostDevice = lost.DefaultRequestHeaders.GetValues(PlatformHeaderNames.DeviceId).Single();
        var session = (await kept.GetFromJsonAsync<List<ActiveSessionDto>>("/api/v1/auth/sessions"))!.Single(s => s.DeviceIdentifier == lostDevice);
        (await kept.DeleteAsync($"/api/v1/auth/sessions/{session.DeviceId}")).IsSuccessStatusCode.ShouldBeTrue();

        (await IsActiveAsync(signedOut)).ShouldBeFalse();
        (await IsActiveAsync(lostPhone)).ShouldBeFalse();
        (await IsActiveAsync(keptPhone)).ShouldBeTrue();
    }

    [Fact]
    public async Task Push_WhenAnEmployeeIsDeactivated_StopsForThatEmployee()
    {
        var company = await CreateApprovedCompanyAsync();
        var (userId, employee) = await AddEmployeeAsync(company.Owner, "Sales Agent", "Agent");
        var (ownerPhone, employeePhone) = (await PhoneAsync(company.Owner), await PhoneAsync(employee));
        var member = (await company.Owner.GetFromJsonAsync<List<MemberListItemDto>>("/api/v1/team/members"))!.Single(m => m.UserId == userId);

        (await company.Owner.PostAsync($"/api/v1/team/members/{member.MembershipId}/deactivate", null)).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        await Factory.DeliverOutboxAsync();

        (await IsActiveAsync(employeePhone)).ShouldBeFalse();
        (await IsActiveAsync(ownerPhone)).ShouldBeTrue();
    }

    [Fact]
    public async Task Push_WhenACompanyIsSuspended_StopsForItsPeople()
    {
        var company = await CreateApprovedCompanyAsync();
        var phone = await PhoneAsync(company.Owner);
        var admin = await AdminAsync("Super Admin");

        (await admin.PostAsJsonAsync($"/api/v1/admin/companies/{company.CompanyId}/suspend", new SuspendCompanyRequest("Legal hold"))).StatusCode.ShouldBe(HttpStatusCode.NoContent);
        await Factory.DeliverOutboxAsync();

        (await IsActiveAsync(phone)).ShouldBeFalse();
    }

    [Fact]
    public async Task Announcement_ToAllCompanies_OpensTheHomePageThatEveryoneHas()
    {
        var developer = await CreateApprovedCompanyAsync();
        var announcement = Guid.NewGuid();
        await using (var scope = Factory.Services.CreateAsyncScope())
        {
            scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
            await scope.ServiceProvider.GetRequiredService<IAnnouncementBroadcastBridge>()
                .BroadcastPlatformAnnouncementAsync(announcement, "News", "خبر", "Body", "نص", audience: 1);
        }

        var inbox = (await developer.Owner.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications"))!;
        inbox.Items.Single(n => n.EntityId == announcement).DeepLink.ShouldBe("/portal");
    }

    /// <summary>Registers the phone the way the app does: with the device ID of its session.</summary>
    private static async Task<string> PhoneAsync(HttpClient client)
    {
        var token = $"ExponentPushToken[{Guid.NewGuid():N}]";
        var deviceId = client.DefaultRequestHeaders.GetValues(PlatformHeaderNames.DeviceId).Single();
        (await client.PostAsJsonAsync("/api/v1/notifications/devices", new RegisterPushDeviceRequest(PushPlatform.Android, token, deviceId))).EnsureSuccessStatusCode();
        return token;
    }

    private async Task<bool> IsActiveAsync(string token)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        scope.ServiceProvider.GetRequiredService<TenantContext>().SetSystemWorkerContext();
        return await scope.ServiceProvider.GetRequiredService<NotificationsDbContext>().PushDeviceTokens.IgnoreQueryFilters()
            .Where(t => t.Token == token).Select(t => t.IsActive).SingleAsync();
    }
}

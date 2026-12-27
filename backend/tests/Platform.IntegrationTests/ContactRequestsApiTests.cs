using System.Net;
using System.Net.Http.Json;
using Platform.Modules.Notifications.Application;
using Platform.Modules.PlatformAdmin.Application;
using Platform.Modules.PlatformAdmin.Domain;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>What visitors write reaches the admin page, and the team marks it once they have called.</summary>
public sealed class ContactRequestsApiTests(FoundationWebApplicationFactory factory)
    : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    private const string Admin = "/api/v1/admin/contact-requests";

    [Fact]
    public async Task Request_IsListedForTheTeam_NotifiesThem_AndCanBeMarkedAndReopened()
    {
        var admin = await AdminAsync("Support Admin");
        using var visitor = Factory.CreateClient();
        var sent = await visitor.PostAsJsonAsync("/api/v1/public/contact", new SendContactMessageRequest(
            "Salma Adel", "salma@example.com", "+20 100 554 2191", "Palm Homes", "sales", "Please call me in the morning."));
        var reference = (await sent.Content.ReadFromJsonAsync<ContactMessageReceipt>())!.Reference;

        var list = (await admin.GetFromJsonAsync<ContactRequestListDto>($"{Admin}?status=1"))!;
        var request = list.Requests.Items.Single(r => r.Reference == reference);
        request.PhoneNumber.ShouldBe("+20 100 554 2191");
        list.NewCount.ShouldBeGreaterThan(0);

        await Factory.DeliverOutboxAsync();
        var inbox = (await admin.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications"))!;
        inbox.Items.ShouldContain(n => n.DeepLink == "/admin/requests");

        (await admin.PostAsync($"{Admin}/{request.Id}/done", null)).IsSuccessStatusCode.ShouldBeTrue();
        var done = (await admin.GetFromJsonAsync<ContactRequestListDto>($"{Admin}?status=2"))!.Requests.Items.Single(r => r.Id == request.Id);
        done.HandledByName.ShouldNotBeNullOrEmpty();

        (await admin.PostAsync($"{Admin}/{request.Id}/reopen", null)).IsSuccessStatusCode.ShouldBeTrue();
        (await admin.GetFromJsonAsync<ContactRequestListDto>($"{Admin}?status=1"))!.Requests.Items.ShouldContain(r => r.Id == request.Id);
    }

    [Fact]
    public async Task List_NeedsTheSupportPermission()
    {
        var company = await CreateApprovedCompanyAsync();

        (await company.Owner.GetAsync(Admin)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await (await AdminAsync("Content Moderator")).GetAsync(Admin)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }
}

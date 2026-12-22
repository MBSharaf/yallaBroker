using System.Net;
using System.Net.Http.Json;
using Platform.Modules.Chat.Application;
using Platform.Modules.Notifications.Application;
using Platform.Modules.Notifications.Domain;
using Platform.Modules.PlatformAdmin.Application;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>A company employee asks, the platform team answers, and nobody else reads it.</summary>
public sealed class SupportTicketsApiTests(FoundationWebApplicationFactory factory)
    : CompanyApiTests(factory), IClassFixture<FoundationWebApplicationFactory>
{
    private const string Mine = "/api/v1/support/tickets";
    private const string Queue = "/api/v1/admin/support/tickets";

    [Fact]
    public async Task Ticket_AnsweredByThePlatform_NotifiesTheEmployeeAndCanBeSolvedAndReopened()
    {
        var company = await CreateApprovedCompanyAsync(CompanyType.Developer, "Ticket Homes");
        var ticket = await OpenAsync(company.Owner, "The price file stops");
        ticket.Ticket.Status.ShouldBe(SupportTicketStatus.Open);
        ticket.Ticket.CompanyName.ShouldBe("Ticket Homes");

        var admin = await AdminAsync("Super Admin");
        var queue = (await admin.GetFromJsonAsync<SupportQueueDto>($"{Queue}?status=1"))!;
        queue.Tickets.Items.ShouldContain(t => t.Id == ticket.Ticket.Id);
        queue.OpenCount.ShouldBeGreaterThan(0);

        var answered = await ReadAsync(await admin.PostAsJsonAsync($"{Queue}/{ticket.Ticket.Id}/messages", new SendSupportMessageRequest("Row 50 has letters in the price.")));
        answered.Ticket.Status.ShouldBe(SupportTicketStatus.Answered);
        answered.Messages[^1].AuthorName.ShouldNotBeNullOrEmpty();

        var seen = (await company.Owner.GetFromJsonAsync<SupportTicketDetailDto>($"{Mine}/{ticket.Ticket.Id}"))!;
        seen.Messages.Select(m => m.IsFromPlatform).ShouldBe([false, true]);
        seen.Messages[1].AuthorName.ShouldBeNull();

        await Factory.DeliverOutboxAsync();
        var inbox = (await company.Owner.GetFromJsonAsync<NotificationPageResponse>("/api/v1/notifications"))!;
        inbox.Items.ShouldContain(n => n.Type == NotificationType.SupportReply && n.DeepLink == $"/portal/support/{ticket.Ticket.Id}");

        (await ReadAsync(await admin.PostAsync($"{Queue}/{ticket.Ticket.Id}/solve", null))).Ticket.Status.ShouldBe(SupportTicketStatus.Solved);
        (await ReadAsync(await company.Owner.PostAsJsonAsync($"{Mine}/{ticket.Ticket.Id}/messages", new SendSupportMessageRequest("It stopped again."))))
            .Ticket.Status.ShouldBe(SupportTicketStatus.Open);
    }

    [Fact]
    public async Task Ticket_IsInvisibleToAnotherCompany_AndTheQueueToCompanies()
    {
        var owner = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var stranger = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var ticket = await OpenAsync(owner.Owner, "Private question");

        (await stranger.Owner.GetAsync($"{Mine}/{ticket.Ticket.Id}")).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await stranger.Owner.PostAsJsonAsync($"{Mine}/{ticket.Ticket.Id}/messages", new SendSupportMessageRequest("hello"))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await stranger.Owner.GetFromJsonAsync<List<SupportTicketDto>>(Mine))!.ShouldBeEmpty();
        (await owner.Owner.GetAsync(Queue)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        var untouched = (await owner.Owner.GetFromJsonAsync<SupportTicketDetailDto>($"{Mine}/{ticket.Ticket.Id}"))!;
        untouched.Messages.Count.ShouldBe(1);
    }

    [Theory]
    [InlineData("", "billing", "text")]
    [InlineData("subject", "hacking", "text")]
    [InlineData("subject", "billing", " ")]
    public async Task Open_WithABadValue_Returns400(string subject, string topic, string message)
    {
        var company = await CreateApprovedCompanyAsync();

        var response = await company.Owner.PostAsJsonAsync(Mine, new OpenSupportTicketRequest(subject, topic, message));

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Queue_NeedsTheSupportPermission()
    {
        (await (await AdminAsync("Support Admin")).GetAsync(Queue)).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await (await AdminAsync("Content Moderator")).GetAsync(Queue)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        (await (await AdminAsync("Support Admin")).GetAsync("/api/v1/admin/billing/subscriptions")).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Conversation_IsRatedByItsBrokerOnly_AndTheDeveloperSeesTheAverage()
    {
        var developer = await CreateApprovedCompanyAsync(CompanyType.Developer);
        var brokerage = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var stranger = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        var started = await brokerage.Owner.PostAsJsonAsync("/api/v1/chat/conversations", new StartConversationRequest(developer.CompanyId));
        var chat = (await started.Content.ReadFromJsonAsync<ConversationDetailDto>())!.Summary;
        var rating = $"/api/v1/chat/conversations/{chat.Id}/rating";

        (await brokerage.Owner.PutAsJsonAsync(rating, new RateConversationRequest(2))).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await brokerage.Owner.PutAsJsonAsync(rating, new RateConversationRequest(4))).StatusCode.ShouldBe(HttpStatusCode.OK);
        (await brokerage.Owner.PutAsJsonAsync(rating, new RateConversationRequest(6))).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await stranger.Owner.PutAsJsonAsync(rating, new RateConversationRequest(1))).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await developer.Owner.PutAsJsonAsync(rating, new RateConversationRequest(5))).StatusCode.ShouldBe(HttpStatusCode.Forbidden);

        var dashboard = (await developer.Owner.GetFromJsonAsync<DeveloperChatDashboardDto>("/api/v1/chat/developer/dashboard"))!;
        dashboard.RatingsCount.ShouldBe(1);
        dashboard.AverageRating.ShouldBe(4);
    }

    [Fact]
    public async Task Reach_CountsFollowersWithoutNamingThem()
    {
        var developer = await CreateApprovedCompanyAsync(CompanyType.Developer);
        var brokerage = await CreateApprovedCompanyAsync(CompanyType.Brokerage);
        (await developer.Owner.GetFromJsonAsync<DeveloperReachDto>("/api/v1/developer/reach"))!.FollowingCompanies.ShouldBe(0);

        (await brokerage.Owner.PostAsync($"/api/v1/marketplace/follows/{developer.CompanyId}", null)).EnsureSuccessStatusCode();

        var reach = (await developer.Owner.GetFromJsonAsync<DeveloperReachDto>("/api/v1/developer/reach"))!;
        reach.FollowingCompanies.ShouldBe(1);
        reach.FollowingBrokers.ShouldBe(1);
        reach.ReachableBrokers.ShouldBeGreaterThan(0);
    }

    private static async Task<SupportTicketDetailDto> OpenAsync(HttpClient owner, string subject)
        => await ReadAsync(await owner.PostAsJsonAsync(Mine, new OpenSupportTicketRequest(subject, "projects", "It stops at row 50.")), HttpStatusCode.Created);

    private static async Task<SupportTicketDetailDto> ReadAsync(HttpResponseMessage response, HttpStatusCode expected = HttpStatusCode.OK)
    {
        response.StatusCode.ShouldBe(expected);
        return (await response.Content.ReadFromJsonAsync<SupportTicketDetailDto>())!;
    }
}

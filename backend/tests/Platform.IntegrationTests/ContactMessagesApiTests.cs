using System.Net;
using System.Net.Http.Json;
using Platform.Modules.PlatformAdmin.Application;
using Shouldly;

namespace Platform.IntegrationTests;

/// <summary>The public contact page: a visitor without an account writes, and the platform's inbox gets it.</summary>
public sealed class ContactMessagesApiTests(FoundationWebApplicationFactory factory) : IClassFixture<FoundationWebApplicationFactory>
{
    private const string Route = "/api/v1/public/contact";

    private static readonly SendContactMessageRequest Valid = new(
        "Salma Adel", "salma@example.com", "+20 100 554 2191", "Palm Homes", "billing", "We paid twice for one month.\nPlease check.");

    [Fact]
    public async Task Send_FromAVisitor_EmailsTheInboxAndSetsTheReplyAddress()
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(Route, Valid);

        response.StatusCode.ShouldBe(HttpStatusCode.Accepted);
        var receipt = (await response.Content.ReadFromJsonAsync<ContactMessageReceipt>())!;
        receipt.Reference.ShouldMatch("^YB-[0-9A-F]{8}$");
        await factory.DeliverOutboxAsync();
        var email = factory.Emails.SentTo(FoundationWebApplicationFactory.ContactInbox)
            .Single(m => m.Subject.Contains(receipt.Reference, StringComparison.Ordinal));
        email.ReplyTo.ShouldBe("salma@example.com");
        email.HtmlBody.ShouldContain("We paid twice for one month.");
        email.HtmlBody.ShouldContain("Palm Homes");
    }

    [Fact]
    public async Task Send_WithHtml_IsShownAsTextInTheEmail()
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(
            Route, Valid with { FullName = "<b>Bold</b>", Message = "<img src=x onerror=alert(1)> hello" });

        var receipt = (await response.Content.ReadFromJsonAsync<ContactMessageReceipt>())!;
        await factory.DeliverOutboxAsync();
        var email = factory.Emails.SentTo(FoundationWebApplicationFactory.ContactInbox)
            .Single(m => m.Subject.Contains(receipt.Reference, StringComparison.Ordinal));
        email.HtmlBody.ShouldNotContain("<img");
        email.HtmlBody.ShouldNotContain("<b>");
        email.HtmlBody.ShouldContain("&lt;img");
    }

    public static TheoryData<string, SendContactMessageRequest> Refused => new()
    {
        { "no name", Valid with { FullName = " " } },
        { "no email", Valid with { Email = "" } },
        { "not an email", Valid with { Email = "salma" } },
        { "a name around the email", Valid with { Email = "Salma <salma@example.com>" } },
        { "a second email header", Valid with { Email = "salma@example.com\r\nBcc: all@example.com" } },
        { "unknown topic", Valid with { Topic = "hack\r\nBcc: all@example.com" } },
        { "short message", Valid with { Message = "hi" } },
        { "very long message", Valid with { Message = new string('a', 4001) } },
    };

    [Theory]
    [MemberData(nameof(Refused), DisableDiscoveryEnumeration = true)]
    public async Task Send_WithABadValue_Returns400(string reason, SendContactMessageRequest request)
    {
        using var client = factory.CreateClient();

        using var response = await client.PostAsJsonAsync(Route, request);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest, reason);
    }
}

public sealed class LimitedContactFactory : FoundationWebApplicationFactory
{
    protected override int CredentialsPerMinute => 3;
}

public sealed class ContactMessagesRateLimitTests(LimitedContactFactory factory) : IClassFixture<LimitedContactFactory>
{
    [Fact]
    public async Task Send_TooOftenFromOneAddress_Returns429()
    {
        using var client = factory.CreateClient();
        var request = new SendContactMessageRequest("Salma Adel", "salma@example.com", null, null, "other", "A message that repeats.");

        for (var i = 0; i < 3; i++)
        {
            using var accepted = await client.PostAsJsonAsync("/api/v1/public/contact", request);
            accepted.StatusCode.ShouldBe(HttpStatusCode.Accepted);
        }

        using var refused = await client.PostAsJsonAsync("/api/v1/public/contact", request);
        refused.StatusCode.ShouldBe(HttpStatusCode.TooManyRequests);
    }
}

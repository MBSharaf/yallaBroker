using System.Net.Mime;
using Platform.Infrastructure.Email;
using Shouldly;

namespace Platform.UnitTests;

public sealed class EmailMessageTests
{
    private static readonly string Link = "https://example.test/accept-invitation?token=a%2Bb&x=1";

    [Fact]
    public void BuildMessage_NamesTheSender_AndCarriesATextCopyWithTheLink()
    {
        var invitation = BilingualEmail.Build(
            "broker@example.com",
            "دعوة",
            new EmailSection("مرحبًا", "دعتك شركتك.", "قبول الدعوة"),
            new EmailSection("Hello", "Your company invited you.", "Accept invitation"),
            Link);

        using var mail = SmtpEmailSender.BuildMessage("send@example.com", invitation);

        mail.From!.DisplayName.ShouldBe("YallaBroker");
        mail.IsBodyHtml.ShouldBeFalse();
        mail.Body.ShouldContain($"Accept invitation: {Link}");
        mail.Body.ShouldContain("دعتك شركتك.");
        mail.Body.ShouldNotContain("<");
        mail.AlternateViews.ShouldHaveSingleItem().ContentType.MediaType.ShouldBe(MediaTypeNames.Text.Html);
    }
}

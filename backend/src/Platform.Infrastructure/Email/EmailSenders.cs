using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Text;
using System.Text.RegularExpressions;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Infrastructure.Email;

public sealed partial class SmtpEmailSender(EmailOptions options) : IEmailSender
{
    private const string SenderName = "YallaBroker";

    public async Task SendAsync(EmailMessage message, CancellationToken cancellationToken = default)
    {
        using var client = new SmtpClient(options.SmtpHost, options.SmtpPort)
        {
            EnableSsl = true,
            Credentials = new NetworkCredential(options.SmtpUser, options.SmtpPassword)
        };
        using var mail = BuildMessage(options.From, message);
        await client.SendMailAsync(mail, cancellationToken);
    }

    /// <summary>A named sender and a text copy beside the HTML: spam filters distrust mail without them.</summary>
    public static MailMessage BuildMessage(string from, EmailMessage message)
    {
        var sender = new MailAddress(from);
        if (sender.DisplayName.Length == 0)
        {
            sender = new MailAddress(sender.Address, SenderName);
        }

        var mail = new MailMessage(sender, new MailAddress(message.To))
        {
            Subject = message.Subject,
            Body = ToText(message.HtmlBody),
            BodyEncoding = Encoding.UTF8,
            SubjectEncoding = Encoding.UTF8
        };
        // The last part is the one mail apps show.
        mail.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(message.HtmlBody, Encoding.UTF8, MediaTypeNames.Text.Html));
        if (message.ReplyTo is not null)
        {
            mail.ReplyToList.Add(new MailAddress(message.ReplyTo));
        }

        return mail;
    }

    private static string ToText(string html)
    {
        var text = Link().Replace(html, "$2: $1");
        text = BlockEnd().Replace(text, "\n");
        text = WebUtility.HtmlDecode(Tag().Replace(text, string.Empty));
        return BlankLines().Replace(text, "\n\n").Trim();
    }

    [GeneratedRegex("<a\\s[^>]*?href=\"([^\"]*)\"[^>]*>(.*?)</a>", RegexOptions.Singleline)]
    private static partial Regex Link();

    [GeneratedRegex("</(p|h2|div)>|<hr[^>]*>")]
    private static partial Regex BlockEnd();

    [GeneratedRegex("<[^>]+>")]
    private static partial Regex Tag();

    [GeneratedRegex("(\\s*\\n){2,}\\s*")]
    private static partial Regex BlankLines();
}

/// <summary>Development only: saves emails to disk so their links can be opened without a mail server.</summary>
public sealed class FileEmailSender(EmailOptions options, IDateTimeProvider clock) : IEmailSender
{
    public async Task SendAsync(EmailMessage message, CancellationToken cancellationToken = default)
    {
        Directory.CreateDirectory(options.DropFolder);
        var recipient = string.Concat(message.To.Select(c => char.IsLetterOrDigit(c) ? c : '_'));
        var file = Path.Combine(options.DropFolder, $"{clock.UtcNow:yyyyMMdd-HHmmssfff}_{recipient}.html");
        var subject = WebUtility.HtmlEncode(message.Subject);
        await File.WriteAllTextAsync(
            file,
            $"<!doctype html><meta charset=\"utf-8\"><title>{subject}</title>{message.HtmlBody}",
            cancellationToken);
    }
}

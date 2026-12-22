using System.Net;
using System.Net.Mail;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Infrastructure.Email;

public sealed class SmtpEmailSender(EmailOptions options) : IEmailSender
{
    public async Task SendAsync(EmailMessage message, CancellationToken cancellationToken = default)
    {
        using var client = new SmtpClient(options.SmtpHost, options.SmtpPort)
        {
            EnableSsl = true,
            Credentials = new NetworkCredential(options.SmtpUser, options.SmtpPassword)
        };
        using var mail = new MailMessage(options.From, message.To, message.Subject, message.HtmlBody) { IsBodyHtml = true };
        if (message.ReplyTo is not null)
        {
            mail.ReplyToList.Add(new MailAddress(message.ReplyTo));
        }

        await client.SendMailAsync(mail, cancellationToken);
    }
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

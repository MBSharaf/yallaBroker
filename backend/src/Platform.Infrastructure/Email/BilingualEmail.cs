using System.Net;
using Platform.Shared.Contracts;

namespace Platform.Infrastructure.Email;

/// <summary>One language of an email. All text is HTML-encoded when the email is built.</summary>
public sealed record EmailSection(string Heading, string Body, string? ButtonLabel = null);

/// <summary>Arabic-first, then English, in one email: accounts do not store a language preference.</summary>
public static class BilingualEmail
{
    public static EmailMessage Build(string to, string subject, EmailSection arabic, EmailSection english, string? link = null)
        => new(to, subject, $"""
            <div style="max-width:560px;margin:auto;padding:24px;font-family:Arial,sans-serif;color:#0F172A;line-height:1.7">
            {Render(arabic, "rtl", link)}
            <hr style="border:0;border-top:1px solid #E2E8F0;margin:24px 0">
            {Render(english, "ltr", link)}
            </div>
            """);

    private static string Render(EmailSection section, string direction, string? link)
    {
        var button = link is null || section.ButtonLabel is null
            ? string.Empty
            : $"<p><a href=\"{WebUtility.HtmlEncode(link)}\" style=\"display:inline-block;padding:12px 24px;border-radius:12px;background:#0F5132;color:#FFFFFF;text-decoration:none\">{WebUtility.HtmlEncode(section.ButtonLabel)}</a></p>";
        return $"<div dir=\"{direction}\"><h2>{WebUtility.HtmlEncode(section.Heading)}</h2><p>{WebUtility.HtmlEncode(section.Body)}</p>{button}</div>";
    }
}

/// <summary>Builds links into the web app for emails.</summary>
public sealed record WebAppLinks(string BaseUrl)
{
    public string WithToken(string path, string token)
        => $"{BaseUrl.TrimEnd('/')}/{path}?token={Uri.EscapeDataString(token)}";

    public string To(string path) => $"{BaseUrl.TrimEnd('/')}/{path}";
}

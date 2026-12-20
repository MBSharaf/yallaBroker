using System.Collections.Concurrent;
using System.Net;
using System.Text.RegularExpressions;
using Platform.Shared.Contracts;

namespace Platform.TestSupport;

public sealed partial class RecordingEmailSender : IEmailSender
{
    private readonly ConcurrentQueue<EmailMessage> _sent = new();

    public Task SendAsync(EmailMessage message, CancellationToken cancellationToken = default)
    {
        _sent.Enqueue(message);
        return Task.CompletedTask;
    }

    public IReadOnlyList<EmailMessage> SentTo(string address)
        => _sent.Where(m => string.Equals(m.To, address, StringComparison.OrdinalIgnoreCase)).ToList();

    /// <summary>The one-time token in the newest email to this address that links to this page.</summary>
    public string TokenFor(string address, string page)
        => SentTo(address)
            .SelectMany(m => TokenLink().Matches(WebUtility.HtmlDecode(m.HtmlBody)))
            .Where(m => m.Groups["page"].Value == page)
            .Select(m => Uri.UnescapeDataString(m.Groups["token"].Value))
            .Last();

    [GeneratedRegex("href=\"[^\"]*/(?<page>[a-z-]+)\\?token=(?<token>[^\"]+)\"")]
    private static partial Regex TokenLink();
}

using System.Text.Encodings.Web;
using System.Text.RegularExpressions;
using Platform.Modules.Catalog.Application;

namespace Platform.Api.Startup;

/// <summary>Writes the tags that WhatsApp and Facebook read to draw the card under a link.</summary>
internal static partial class SharePreview
{
    public static string AddTo(string page, LinkPreview preview, string url, string imageUrl)
    {
        var (title, description) = (Encode(preview.Title), Encode(preview.Description));
        var tags = $"""
            <title>{title}</title>
            <meta name="description" content="{description}" />
            <meta property="og:type" content="website" />
            <meta property="og:site_name" content="YallaBroker" />
            <meta property="og:title" content="{title}" />
            <meta property="og:description" content="{description}" />
            <meta property="og:url" content="{Encode(url)}" />
            <meta property="og:image" content="{Encode(imageUrl)}" />
            <meta name="twitter:card" content="summary_large_image" />
            """;

        // The tags of the website itself would win, because readers take the first ones they meet.
        var bare = GeneralTags().Replace(page, string.Empty);
        var end = bare.IndexOf("</head>", StringComparison.OrdinalIgnoreCase);
        return end < 0 ? tags + bare : bare.Insert(end, tags);
    }

    private static string Encode(string text) => HtmlEncoder.Create(System.Text.Unicode.UnicodeRanges.BasicLatin, System.Text.Unicode.UnicodeRanges.Arabic).Encode(text);

    [GeneratedRegex("""<meta\s+(?:name="(?:description|twitter:[^"]*)"|property="og:[^"]*")[^>]*>|<title>.*?</title>""", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex GeneralTags();
}

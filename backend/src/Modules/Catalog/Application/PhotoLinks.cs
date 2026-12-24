using System.Text.RegularExpressions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Catalog.Application;

/// <summary>Photos that stay on the developer's own site. The server never opens these addresses; only the reader's browser does.</summary>
public static partial class PhotoLinks
{
    public const int MaxLength = 2000;
    private const int MaxPhotos = 10;
    private const string DriveHost = "drive.google.com";

    /// <summary>Reads the links in one cell of a sheet. An empty cell is a valid "nothing".</summary>
    public static bool TryRead(string? cell, out IReadOnlyList<string>? links)
    {
        links = null;
        if (string.IsNullOrWhiteSpace(cell))
        {
            return true;
        }

        var found = new List<string>();
        foreach (var text in Separators().Split(cell.Trim()).Where(part => part.Length > 0))
        {
            if (text.Length > MaxLength || !Uri.TryCreate(text, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps || uri.UserInfo.Length > 0)
            {
                return false;
            }

            found.Add(PictureOf(uri));
        }

        links = found.Distinct().Take(MaxPhotos).ToList();
        return true;
    }

    /// <summary>A Google Drive link opens a page, not a picture. This is the address of the picture itself.</summary>
    private static string PictureOf(Uri uri)
        => uri.Host == DriveHost && DriveFile().Match(uri.PathAndQuery) is { Success: true } match
            ? $"https://{DriveHost}/thumbnail?id={match.Groups["id"].Value}&sz=w1600"
            : uri.AbsoluteUri;

    public static string UrlOf(IObjectStorage storage, string storageKey, string? externalUrl, DateTime utcNow)
        => externalUrl ?? storage.CreateObjectDownloadUrl(storageKey, utcNow).Url;

    /// <summary>A comma only separates when another link follows it, because some picture addresses contain commas.</summary>
    [GeneratedRegex(@"[\s;|]+|[,،]\s*(?=[a-z]+:)", RegexOptions.IgnoreCase)]
    private static partial Regex Separators();

    [GeneratedRegex(@"^/(?:file/d/|open\?id=|uc\?(?:.*&)?id=)(?<id>[\w-]{10,})")]
    private static partial Regex DriveFile();
}

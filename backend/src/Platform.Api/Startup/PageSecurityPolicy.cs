namespace Platform.Api.Startup;

/// <summary>
/// What the pages of the website may load. Scripts come only from our own files, so a script that someone manages to write into
/// a name, a message or a post does not run, and no other site may show our pages inside its own.
/// </summary>
public sealed class PageSecurityPolicy
{
    public PageSecurityPolicy(IConfiguration configuration)
    {
        // With S3, browsers send files to the storage itself and play voice notes from it.
        var storage = Uri.TryCreate(configuration["STORAGE_ENDPOINT"], UriKind.Absolute, out var endpoint)
            ? $" {endpoint.GetLeftPart(UriPartial.Authority)} {endpoint.Scheme}://*.{endpoint.Authority}"
            : string.Empty;
        // Older Safari does not count the live connection of our own address as 'self'.
        var live = Uri.TryCreate(configuration["WEB_APP_BASE_URL"], UriKind.Absolute, out var site) ? $" {(site.Scheme == "https" ? "wss" : "ws")}://{site.Authority}" : string.Empty;
        Value = string.Join("; ",
            "default-src 'self'",
            "script-src 'self'",
            // The animations write their styles into the page.
            "style-src 'self' 'unsafe-inline'",
            // Developers may give the address of a photo on another site.
            "img-src 'self' data: blob: https:",
            $"media-src 'self' blob: https:{storage}",
            "font-src 'self' data:",
            $"connect-src 'self'{live}{storage}",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'");
    }

    public string Value { get; }
}

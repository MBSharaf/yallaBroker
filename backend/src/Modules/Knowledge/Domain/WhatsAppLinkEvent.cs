using Platform.Shared.Entities;

namespace Platform.Modules.Knowledge.Domain;

/// <summary>
/// Live tracking of WhatsApp Broadcaster share generations and public teaser link clicks
/// so Developer Reports (FR-28) compute genuine link effectiveness &amp; click-to-lead metrics.
/// </summary>
public sealed class WhatsAppLinkEvent : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public Guid ProjectId { get; private set; }
    public string ProjectName { get; private set; } = string.Empty;
    public WhatsAppLinkEventKind EventKind { get; private set; }
    public string LanguageCode { get; private set; } = "ar";
    public DateTime OccurredAtUtc { get; private set; }

    private WhatsAppLinkEvent() { }

    public static WhatsAppLinkEvent Create(
        Guid developerTenantId,
        Guid projectId,
        string projectName,
        WhatsAppLinkEventKind kind,
        string languageCode,
        DateTime utcNow)
    {
        var cleanName = projectName.Trim();
        return new WhatsAppLinkEvent
        {
            TenantId = developerTenantId,
            ProjectId = projectId,
            ProjectName = cleanName.Length <= 200 ? cleanName : cleanName[..200],
            EventKind = kind,
            LanguageCode = string.IsNullOrWhiteSpace(languageCode) ? "ar" : languageCode.Trim().ToLowerInvariant()[..Math.Min(10, languageCode.Trim().Length)],
            OccurredAtUtc = utcNow,
            CreatedAtUtc = utcNow
        };
    }
}

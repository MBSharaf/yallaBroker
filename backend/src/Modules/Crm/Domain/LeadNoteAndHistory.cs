using Platform.Shared.Abstractions;
using Platform.Shared.Entities;

namespace Platform.Modules.Crm.Domain;

/// <summary>
/// Lead note with strict dual-layer isolation (DTO + SQL Server RLS fn_CrmNoteVisibilityPredicate):
/// rows with IsInternal = true are strictly invisible to Brokerages at the database engine level.
/// </summary>
public sealed class LeadNote : BaseEntity, IBilateralTenantOwned
{
    public Guid LeadId { get; private set; }
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public Guid AuthorUserId { get; private set; }
    public string AuthorDisplayName { get; private set; } = string.Empty;
    public CompanyType AuthorCompanyType { get; private set; }
    public string Content { get; private set; } = string.Empty;
    public bool IsInternal { get; private set; }

    public Lead? Lead { get; private set; }

    private LeadNote() { }

    public static LeadNote Create(
        Guid leadId,
        Guid developerTenantId,
        Guid brokerageTenantId,
        Guid authorUserId,
        string authorDisplayName,
        CompanyType authorCompanyType,
        string content,
        bool isInternal,
        DateTime utcNow)
    {
        if (isInternal && authorCompanyType != CompanyType.Developer)
        {
            throw new InvalidOperationException("Only developers may create internal lead notes.");
        }

        var trimmed = content.Trim();
        return new LeadNote
        {
            LeadId = leadId,
            DeveloperTenantId = developerTenantId,
            BrokerageTenantId = brokerageTenantId,
            AuthorUserId = authorUserId,
            AuthorDisplayName = authorDisplayName.Trim()[..Math.Min(authorDisplayName.Trim().Length, 160)],
            AuthorCompanyType = authorCompanyType,
            Content = trimmed[..Math.Min(trimmed.Length, 2000)],
            IsInternal = isInternal,
            CreatedAtUtc = utcNow
        };
    }
}

public sealed class LeadHistory : BaseEntity, IBilateralTenantOwned
{
    public Guid LeadId { get; private set; }
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public Guid ActorUserId { get; private set; }
    public string ActorDisplayName { get; private set; } = string.Empty;
    public CompanyType ActorCompanyType { get; private set; }
    public string EventType { get; private set; } = string.Empty;
    public LeadStatus? FromStatus { get; private set; }
    public LeadStatus? ToStatus { get; private set; }
    public string Summary { get; private set; } = string.Empty;
    public DateTime OccurredAtUtc { get; private set; }

    public Lead? Lead { get; private set; }

    private LeadHistory() { }

    public static LeadHistory Create(
        Guid leadId,
        Guid developerTenantId,
        Guid brokerageTenantId,
        Guid actorUserId,
        string actorDisplayName,
        CompanyType actorCompanyType,
        string eventType,
        LeadStatus? fromStatus,
        LeadStatus? toStatus,
        string summary,
        DateTime utcNow)
    {
        return new LeadHistory
        {
            LeadId = leadId,
            DeveloperTenantId = developerTenantId,
            BrokerageTenantId = brokerageTenantId,
            ActorUserId = actorUserId,
            ActorDisplayName = actorDisplayName.Trim()[..Math.Min(actorDisplayName.Trim().Length, 160)],
            ActorCompanyType = actorCompanyType,
            EventType = eventType.Trim(),
            FromStatus = fromStatus,
            ToStatus = toStatus,
            Summary = summary.Trim()[..Math.Min(summary.Trim().Length, 500)],
            OccurredAtUtc = utcNow,
            CreatedAtUtc = utcNow
        };
    }
}

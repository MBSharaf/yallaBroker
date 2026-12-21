using Platform.Shared.Abstractions;
using Platform.Shared.Entities;

namespace Platform.Modules.Crm.Domain;

public sealed class DealNote : BaseEntity, IBilateralTenantOwned
{
    public Guid DealId { get; private set; }
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public Guid AuthorUserId { get; private set; }
    public string AuthorDisplayName { get; private set; } = string.Empty;
    public CompanyType AuthorCompanyType { get; private set; }
    public string Content { get; private set; } = string.Empty;
    public bool IsInternal { get; private set; }

    public Deal? Deal { get; private set; }

    private DealNote() { }

    public static DealNote Create(
        Guid dealId,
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
            throw new InvalidOperationException("Only developers may create internal deal notes.");
        }

        var trimmed = content.Trim();
        return new DealNote
        {
            DealId = dealId,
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

public sealed class DealHistory : BaseEntity, IBilateralTenantOwned
{
    public Guid DealId { get; private set; }
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public Guid ActorUserId { get; private set; }
    public string ActorDisplayName { get; private set; } = string.Empty;
    public CompanyType ActorCompanyType { get; private set; }
    public string EventType { get; private set; } = string.Empty;
    public DealStatus? FromStatus { get; private set; }
    public DealStatus? ToStatus { get; private set; }
    public string Summary { get; private set; } = string.Empty;
    public DateTime OccurredAtUtc { get; private set; }

    public Deal? Deal { get; private set; }

    private DealHistory() { }

    public static DealHistory Create(
        Guid dealId,
        Guid developerTenantId,
        Guid brokerageTenantId,
        Guid actorUserId,
        string actorDisplayName,
        CompanyType actorCompanyType,
        string eventType,
        DealStatus? fromStatus,
        DealStatus? toStatus,
        string summary,
        DateTime utcNow)
    {
        return new DealHistory
        {
            DealId = dealId,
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

public sealed class DealDocument : BaseEntity, IBilateralTenantOwned
{
    public Guid DealId { get; private set; }
    public Guid DeveloperTenantId { get; set; }
    public Guid BrokerageTenantId { get; set; }
    public Guid UploadedByUserId { get; private set; }
    public string UploaderDisplayName { get; private set; } = string.Empty;
    public string StorageKey { get; private set; } = string.Empty;
    public string FileName { get; private set; } = string.Empty;
    public string ContentType { get; private set; } = string.Empty;
    public long SizeBytes { get; private set; }
    public DealDocumentCategory Category { get; private set; }
    public bool IsInternal { get; private set; }
    public bool IsVerified { get; private set; }

    public Deal? Deal { get; private set; }

    private DealDocument() { }

    public static DealDocument CreatePending(
        Guid dealId,
        Guid developerTenantId,
        Guid brokerageTenantId,
        Guid uploadedByUserId,
        string uploaderDisplayName,
        string storageKey,
        string fileName,
        string contentType,
        long sizeBytes,
        DealDocumentCategory category,
        bool isInternal,
        DateTime utcNow)
    {
        return new DealDocument
        {
            DealId = dealId,
            DeveloperTenantId = developerTenantId,
            BrokerageTenantId = brokerageTenantId,
            UploadedByUserId = uploadedByUserId,
            UploaderDisplayName = uploaderDisplayName.Trim()[..Math.Min(uploaderDisplayName.Trim().Length, 160)],
            StorageKey = storageKey,
            FileName = fileName.Trim()[..Math.Min(fileName.Trim().Length, 240)],
            ContentType = contentType.Trim().ToLowerInvariant(),
            SizeBytes = sizeBytes,
            Category = category,
            IsInternal = isInternal,
            IsVerified = false,
            CreatedAtUtc = utcNow
        };
    }

    public void MarkVerified(long actualSizeBytes, DateTime utcNow)
    {
        SizeBytes = actualSizeBytes;
        IsVerified = true;
        UpdatedAtUtc = utcNow;
    }
}

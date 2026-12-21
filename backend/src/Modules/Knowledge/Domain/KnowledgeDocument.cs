using Platform.Shared.Entities;

namespace Platform.Modules.Knowledge.Domain;

/// <summary>
/// Official Knowledge Center item owned by a Developer (Brochure, Price List, Payment Plan, FAQ, Guideline).
/// Supports versioned files (S3 presigned + Magic-Byte verified), Dual-VIP visibility, and explicit AI Source authorization.
/// </summary>
public sealed class KnowledgeDocument : BaseEntity, ITenantOwned, IHasRowVersion
{
    public Guid TenantId { get; set; }
    public string DeveloperName { get; private set; } = string.Empty;
    public string Title { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public KnowledgeCategory Category { get; private set; }

    public Guid? ProjectId { get; private set; }
    public string? ProjectName { get; private set; }
    public Guid? UnitId { get; private set; }
    public string? UnitCode { get; private set; }

    public KnowledgeVisibilityMode VisibilityMode { get; private set; } = KnowledgeVisibilityMode.InternalOnly;
    public KnowledgeDocumentStatus Status { get; private set; } = KnowledgeDocumentStatus.Draft;
    public bool IsAiSourceEnabled { get; private set; }

    public string LanguageCode { get; private set; } = "both";
    public string? TagsCsv { get; private set; }
    public string? FaqQuestion { get; private set; }
    public string? FaqAnswer { get; private set; }

    public int CurrentVersionNumber { get; private set; }
    public string? CurrentStorageKey { get; private set; }
    public string? CurrentFileName { get; private set; }
    public string? CurrentContentType { get; private set; }
    public long? CurrentFileSizeBytes { get; private set; }
    public bool CurrentFileVerified { get; private set; }

    public DateTime? PublishedAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    public List<KnowledgeDocumentVersion> Versions { get; } = [];

    private KnowledgeDocument() { }

    public static KnowledgeDocument Create(
        Guid developerTenantId,
        string developerName,
        string title,
        string? description,
        KnowledgeCategory category,
        Guid? projectId,
        string? projectName,
        Guid? unitId,
        string? unitCode,
        KnowledgeVisibilityMode visibilityMode,
        KnowledgeDocumentStatus initialStatus,
        bool isAiSourceEnabled,
        string? languageCode,
        string? tagsCsv,
        string? faqQuestion,
        string? faqAnswer,
        DateTime utcNow)
    {
        return new KnowledgeDocument
        {
            TenantId = developerTenantId,
            DeveloperName = TrimTo(developerName, 200),
            Title = TrimTo(title, 220),
            Description = TrimOrNull(description, 2000),
            Category = category,
            ProjectId = projectId,
            ProjectName = TrimOrNull(projectName, 200),
            UnitId = unitId,
            UnitCode = TrimOrNull(unitCode, 80),
            VisibilityMode = visibilityMode,
            Status = initialStatus,
            IsAiSourceEnabled = isAiSourceEnabled,
            LanguageCode = NormalizeLanguage(languageCode),
            TagsCsv = NormalizeTags(tagsCsv),
            FaqQuestion = TrimOrNull(faqQuestion, 500),
            FaqAnswer = TrimOrNull(faqAnswer, 4000),
            CurrentVersionNumber = 0,
            PublishedAtUtc = initialStatus == KnowledgeDocumentStatus.Active ? utcNow : null,
            CreatedAtUtc = utcNow
        };
    }

    public void UpdateMetadata(
        string title,
        string? description,
        KnowledgeCategory category,
        Guid? projectId,
        string? projectName,
        Guid? unitId,
        string? unitCode,
        KnowledgeVisibilityMode visibilityMode,
        string? languageCode,
        string? tagsCsv,
        string? faqQuestion,
        string? faqAnswer,
        DateTime utcNow)
    {
        Title = TrimTo(title, 220);
        Description = TrimOrNull(description, 2000);
        Category = category;
        ProjectId = projectId;
        ProjectName = TrimOrNull(projectName, 200);
        UnitId = unitId;
        UnitCode = TrimOrNull(unitCode, 80);
        VisibilityMode = visibilityMode;
        LanguageCode = NormalizeLanguage(languageCode);
        TagsCsv = NormalizeTags(tagsCsv);
        FaqQuestion = TrimOrNull(faqQuestion, 500);
        FaqAnswer = TrimOrNull(faqAnswer, 4000);
        UpdatedAtUtc = utcNow;
    }

    public void SetAiSourceEnabled(bool enabled, DateTime utcNow)
    {
        IsAiSourceEnabled = enabled;
        UpdatedAtUtc = utcNow;
    }

    public void SetStatus(KnowledgeDocumentStatus status, DateTime utcNow)
    {
        Status = status;
        if (status == KnowledgeDocumentStatus.Active && !PublishedAtUtc.HasValue)
        {
            PublishedAtUtc = utcNow;
        }

        UpdatedAtUtc = utcNow;
    }

    public void PromoteVerifiedVersion(KnowledgeDocumentVersion version, DateTime utcNow)
    {
        CurrentVersionNumber = version.VersionNumber;
        CurrentStorageKey = version.StorageKey;
        CurrentFileName = version.FileName;
        CurrentContentType = version.ContentType;
        CurrentFileSizeBytes = version.FileSizeBytes;
        CurrentFileVerified = version.IsFileVerified;
        UpdatedAtUtc = utcNow;
    }

    public void RecordTextRevision(int versionNumber, string? faqQuestion, string? faqAnswer, DateTime utcNow)
    {
        CurrentVersionNumber = versionNumber;
        if (faqQuestion is not null) FaqQuestion = TrimOrNull(faqQuestion, 500);
        if (faqAnswer is not null) FaqAnswer = TrimOrNull(faqAnswer, 4000);
        UpdatedAtUtc = utcNow;
    }

    private static string NormalizeLanguage(string? value)
    {
        var v = value?.Trim().ToLowerInvariant();
        return v is "ar" or "en" or "both" ? v : "both";
    }

    private static string? NormalizeTags(string? tagsCsv)
    {
        if (string.IsNullOrWhiteSpace(tagsCsv)) return null;
        var clean = string.Join(", ", tagsCsv
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Take(12));
        return TrimOrNull(clean, 400);
    }

    private static string TrimTo(string value, int max)
    {
        var trimmed = value.Trim();
        return trimmed.Length <= max ? trimmed : trimmed[..max];
    }

    private static string? TrimOrNull(string? value, int max)
        => string.IsNullOrWhiteSpace(value) ? null : TrimTo(value, max);
}

/// <summary>
/// Immutable revision snapshot of a KnowledgeDocument (file upload or text/FAQ revision).
/// </summary>
public sealed class KnowledgeDocumentVersion : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public Guid KnowledgeDocumentId { get; private set; }
    public KnowledgeDocument? Document { get; private set; }

    public int VersionNumber { get; private set; }
    public string ChangeNote { get; private set; } = string.Empty;

    public string? StorageKey { get; private set; }
    public string? FileName { get; private set; }
    public string? ContentType { get; private set; }
    public long? FileSizeBytes { get; private set; }
    public bool IsFileVerified { get; private set; }
    public string? TextContentSnapshot { get; private set; }

    public Guid UploadedByUserId { get; private set; }
    public string UploadedByDisplayName { get; private set; } = string.Empty;
    public DateTime PublishedAtUtc { get; private set; }

    private KnowledgeDocumentVersion() { }

    public static KnowledgeDocumentVersion CreatePendingFile(
        Guid developerTenantId,
        Guid documentId,
        int versionNumber,
        string changeNote,
        string storageKey,
        string fileName,
        string contentType,
        long declaredSizeBytes,
        Guid uploadedByUserId,
        string uploadedByDisplayName,
        DateTime utcNow)
    {
        return new KnowledgeDocumentVersion
        {
            TenantId = developerTenantId,
            KnowledgeDocumentId = documentId,
            VersionNumber = versionNumber,
            ChangeNote = TrimTo(string.IsNullOrWhiteSpace(changeNote) ? $"Version {versionNumber}" : changeNote, 400),
            StorageKey = TrimTo(storageKey, 500),
            FileName = TrimTo(fileName, 260),
            ContentType = TrimTo(contentType.ToLowerInvariant(), 120),
            FileSizeBytes = declaredSizeBytes,
            IsFileVerified = false,
            UploadedByUserId = uploadedByUserId,
            UploadedByDisplayName = TrimTo(uploadedByDisplayName, 160),
            PublishedAtUtc = utcNow,
            CreatedAtUtc = utcNow
        };
    }

    public static KnowledgeDocumentVersion CreateTextRevision(
        Guid developerTenantId,
        Guid documentId,
        int versionNumber,
        string changeNote,
        string textSnapshot,
        Guid uploadedByUserId,
        string uploadedByDisplayName,
        DateTime utcNow)
    {
        return new KnowledgeDocumentVersion
        {
            TenantId = developerTenantId,
            KnowledgeDocumentId = documentId,
            VersionNumber = versionNumber,
            ChangeNote = TrimTo(string.IsNullOrWhiteSpace(changeNote) ? $"Revision v{versionNumber}" : changeNote, 400),
            IsFileVerified = true,
            TextContentSnapshot = TrimTo(textSnapshot, 4000),
            UploadedByUserId = uploadedByUserId,
            UploadedByDisplayName = TrimTo(uploadedByDisplayName, 160),
            PublishedAtUtc = utcNow,
            CreatedAtUtc = utcNow
        };
    }

    public void MarkFileVerified(long actualSizeBytes, DateTime utcNow)
    {
        FileSizeBytes = actualSizeBytes;
        IsFileVerified = true;
        PublishedAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    private static string TrimTo(string value, int max)
    {
        var trimmed = value.Trim();
        return trimmed.Length <= max ? trimmed : trimmed[..max];
    }
}

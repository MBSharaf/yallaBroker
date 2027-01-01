using Platform.Shared.Entities;

namespace Platform.Modules.Catalog.Domain;

public enum DrawingPageStatus : byte { Uploading = 1, Waiting = 2, Sent = 3, Read = 4, Failed = 5 }

/// <summary>One page of a developer's PDF, kept as a picture. The AI team says what is on it.</summary>
public sealed class DrawingPage : BaseEntity, ITenantOwned
{
    public const int MaxTextLength = 4000;
    public const int MaxErrorLength = 500;

    public Guid TenantId { get; set; }
    public Guid ProjectId { get; private set; }

    /// <summary>All pages of one uploaded PDF.</summary>
    public Guid JobId { get; private set; }
    public string FileName { get; private set; } = string.Empty;
    public int PageNumber { get; private set; }
    public int PageCount { get; private set; }
    public string StorageKey { get; private set; } = string.Empty;
    public int WidthPx { get; private set; }
    public int HeightPx { get; private set; }

    /// <summary>The text inside the PDF page, which helps to read names and sizes.</summary>
    public string? PageText { get; private set; }
    public DrawingPageStatus Status { get; private set; } = DrawingPageStatus.Uploading;
    public int Attempts { get; private set; }
    public DateTime? SentAtUtc { get; private set; }
    public DateTime? ReadAtUtc { get; private set; }

    /// <summary>JSON of the checked items. Kept when a later attempt fails.</summary>
    public string? ResultJson { get; private set; }
    public string? Error { get; private set; }

    private DrawingPage() { }

    public static DrawingPage Create(
        Guid tenantId, Guid projectId, Guid jobId, string fileName, int number, int count, string storageKey, int width, int height, string? text)
    {
        var clean = Text.OrNull(text);
        return new DrawingPage
        {
            TenantId = tenantId, ProjectId = projectId, JobId = jobId, FileName = fileName, PageNumber = number, PageCount = count,
            StorageKey = storageKey, WidthPx = width, HeightPx = height,
            PageText = clean?.Length > MaxTextLength ? clean[..MaxTextLength] : clean
        };
    }

    /// <summary>Ready to be read, for the first time or again.</summary>
    public void Wait()
    {
        Status = DrawingPageStatus.Waiting;
        Attempts = 0;
        SentAtUtc = null;
        Error = null;
    }

    public void MarkRead(string resultJson, DateTime utcNow)
    {
        Status = DrawingPageStatus.Read;
        ResultJson = resultJson;
        ReadAtUtc = utcNow;
        Error = null;
    }

    public void Fail(string error)
    {
        Status = DrawingPageStatus.Failed;
        Error = error.Length > MaxErrorLength ? error[..MaxErrorLength] : error;
    }
}

namespace Platform.Modules.PlatformAdmin.Domain;

/// <summary>What the platform team writes about a company for itself. The company never sees it.</summary>
public sealed class CompanyNote
{
    public const int MaxLength = 2000;

    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid CompanyId { get; private set; }
    public Guid AuthorUserId { get; private set; }
    public string AuthorName { get; private set; } = string.Empty;
    public string Body { get; private set; } = string.Empty;
    public DateTime CreatedAtUtc { get; private set; }

    private CompanyNote() { }

    public static CompanyNote Write(Guid companyId, Guid authorUserId, string authorName, string body, DateTime utcNow) => new()
    {
        CompanyId = companyId,
        AuthorUserId = authorUserId,
        AuthorName = authorName,
        Body = body.Trim(),
        CreatedAtUtc = utcNow
    };
}

namespace Platform.Modules.PlatformAdmin.Domain;

/// <summary>
/// Immutable governance record capturing when a Platform Content Moderator removed a violating developer post.
/// Kept alongside aud.AuditLogs for compliance and content-safety reporting.
/// </summary>
public sealed class PostModerationRecord
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid PostId { get; private set; }
    public Guid DeveloperTenantId { get; private set; }
    public string DeveloperName { get; private set; } = string.Empty;
    public string PostTitle { get; private set; } = string.Empty;
    public string Reason { get; private set; } = string.Empty;
    public Guid ModeratedByAdminId { get; private set; }
    public DateTime ModeratedAtUtc { get; private set; }

    private PostModerationRecord() { }

    public static PostModerationRecord Create(
        Guid postId,
        Guid developerTenantId,
        string developerName,
        string postTitle,
        string reason,
        Guid moderatedByAdminId,
        DateTime moderatedAtUtc)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(reason);
        return new PostModerationRecord
        {
            PostId = postId,
            DeveloperTenantId = developerTenantId,
            DeveloperName = developerName.Trim(),
            PostTitle = postTitle.Trim(),
            Reason = reason.Trim(),
            ModeratedByAdminId = moderatedByAdminId,
            ModeratedAtUtc = moderatedAtUtc
        };
    }
}

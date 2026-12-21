using Platform.Shared.Entities;

namespace Platform.Modules.Catalog.Domain;

public enum PostType : byte
{
    NewProject = 1,
    NewUnit = 2,
    PriceUpdate = 3,
    SpecialOffer = 4,
    ProjectUpdate = 5,
    CompanyNews = 6,
    MarketingPost = 7,
    GeneralAnnouncement = 8
}

public enum PostStatus : byte
{
    Draft = 1,
    Published = 2,
    Scheduled = 3,
    Archived = 4
}

public sealed record PostDetails(
    string Title,
    string Body,
    PostType Type,
    Guid? ProjectId,
    Guid? UnitId);

/// <summary>Marketing or update announcement created by a developer. Separate from structured Unit listings.</summary>
public sealed class Post : BaseEntity, ITenantOwned, IHasRowVersion, IVisibleItem
{
    public Guid TenantId { get; set; }
    public string Title { get; private set; } = string.Empty;
    public string Body { get; private set; } = string.Empty;
    public PostType Type { get; private set; } = PostType.GeneralAnnouncement;
    public PostStatus Status { get; private set; } = PostStatus.Draft;
    public VisibilityMode VisibilityMode { get; private set; } = VisibilityMode.Public;
    public DateTime? EarlyAccessEndsAtUtc { get; private set; }
    public Guid? ProjectId { get; private set; }
    public Guid? UnitId { get; private set; }
    public DateTime? ScheduledForUtc { get; private set; }
    public DateTime? PublishedAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private Post() { }

    public static Post Create(Guid tenantId, PostDetails details)
    {
        var post = new Post { TenantId = tenantId };
        post.Update(details);
        return post;
    }

    public void Update(PostDetails details)
    {
        Title = details.Title.Trim();
        Body = details.Body.Trim();
        Type = details.Type;
        ProjectId = details.ProjectId;
        UnitId = details.UnitId;
    }

    public void SetStatus(PostStatus status, DateTime? scheduledForUtc, DateTime utcNow)
    {
        Status = status;
        ScheduledForUtc = status == PostStatus.Scheduled ? scheduledForUtc : null;
        if (status == PostStatus.Published && PublishedAtUtc is null)
        {
            PublishedAtUtc = utcNow;
        }
    }

    public void SetVisibility(VisibilityMode mode, DateTime? earlyAccessEndsAtUtc)
    {
        VisibilityMode = mode;
        EarlyAccessEndsAtUtc = mode == VisibilityMode.PlatformVipEarlyAccess ? earlyAccessEndsAtUtc : null;
    }
}

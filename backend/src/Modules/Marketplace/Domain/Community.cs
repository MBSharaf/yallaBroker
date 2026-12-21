using Platform.Shared.Entities;

namespace Platform.Modules.Marketplace.Domain;

/// <summary>Platform-managed real estate community (e.g. New Capital, North Coast, Commercial).</summary>
public sealed class Community : BaseEntity, IHasRowVersion
{
    public string Slug { get; private set; } = string.Empty;
    public string NameEn { get; private set; } = string.Empty;
    public string NameAr { get; private set; } = string.Empty;
    public string? DescriptionEn { get; private set; }
    public string? DescriptionAr { get; private set; }
    public string? CoverImageUrl { get; private set; }
    public string? PostingRules { get; private set; }
    public bool IsActive { get; private set; } = true;
    public bool IsArchived { get; private set; }
    public int DisplayOrder { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private Community() { }

    public static Community Create(
        string slug,
        string nameEn,
        string nameAr,
        string? descriptionEn,
        string? descriptionAr,
        string? coverImageUrl,
        string? postingRules,
        int displayOrder)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(slug);
        ArgumentException.ThrowIfNullOrWhiteSpace(nameEn);
        ArgumentException.ThrowIfNullOrWhiteSpace(nameAr);

        return new Community
        {
            Slug = NormalizeSlug(slug),
            NameEn = nameEn.Trim(),
            NameAr = nameAr.Trim(),
            DescriptionEn = NullIfBlank(descriptionEn),
            DescriptionAr = NullIfBlank(descriptionAr),
            CoverImageUrl = NullIfBlank(coverImageUrl),
            PostingRules = NullIfBlank(postingRules),
            DisplayOrder = displayOrder,
            IsActive = true,
            IsArchived = false
        };
    }

    public void Update(
        string nameEn,
        string nameAr,
        string? descriptionEn,
        string? descriptionAr,
        string? coverImageUrl,
        string? postingRules,
        int displayOrder,
        bool isActive)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(nameEn);
        ArgumentException.ThrowIfNullOrWhiteSpace(nameAr);

        NameEn = nameEn.Trim();
        NameAr = nameAr.Trim();
        DescriptionEn = NullIfBlank(descriptionEn);
        DescriptionAr = NullIfBlank(descriptionAr);
        CoverImageUrl = NullIfBlank(coverImageUrl);
        PostingRules = NullIfBlank(postingRules);
        DisplayOrder = displayOrder;
        IsActive = isActive;
    }

    public void Archive()
    {
        IsArchived = true;
        IsActive = false;
    }

    public void Restore()
    {
        IsArchived = false;
        IsActive = true;
    }

    public static string NormalizeSlug(string raw)
        => string.Join('-', raw.Trim().ToLowerInvariant().Split([' ', '_'], StringSplitOptions.RemoveEmptyEntries));

    private static string? NullIfBlank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

/// <summary>Associates a developer's published post with a Marketplace community and optional pin window.</summary>
public sealed class CommunityPost
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid CommunityId { get; private set; }
    public Community? Community { get; private set; }
    public Guid PostId { get; private set; }
    public Guid DeveloperTenantId { get; private set; }
    public bool IsPinned { get; private set; }
    public DateTime? PinnedUntilUtc { get; private set; }
    public DateTime AssignedAtUtc { get; private set; }
    public Guid? AssignedByUserId { get; private set; }

    private CommunityPost() { }

    public static CommunityPost Create(Guid communityId, Guid postId, Guid developerTenantId, Guid? userId, DateTime utcNow)
        => new()
        {
            CommunityId = communityId,
            PostId = postId,
            DeveloperTenantId = developerTenantId,
            IsPinned = false,
            AssignedAtUtc = utcNow,
            AssignedByUserId = userId
        };

    public void SetPinned(bool pinned, DateTime? pinnedUntilUtc)
    {
        IsPinned = pinned;
        PinnedUntilUtc = pinned ? pinnedUntilUtc : null;
    }
}

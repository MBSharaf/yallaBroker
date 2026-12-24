using Platform.Shared.Entities;

namespace Platform.Modules.Catalog.Domain;

public enum CatalogAssetOwnerKind : byte
{
    CompanyProfile = 1,
    Project = 2,
    Unit = 3,
    Post = 4
}

public enum CatalogAssetRole : byte
{
    Logo = 1,
    Cover = 2,
    GalleryImage = 3,
    BrochurePdf = 4,
    Document = 5,
    FloorPlan = 6,
    PostMedia = 7
}

/// <summary>Tenant-scoped image or PDF brochure attached to a profile, project, unit or post.</summary>
public sealed class CatalogAsset : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public CatalogAssetOwnerKind OwnerKind { get; private set; }
    public Guid OwnerId { get; private set; }
    public CatalogAssetRole Role { get; private set; }
    public string FileName { get; private set; } = string.Empty;
    public string StorageKey { get; private set; } = string.Empty;
    public string ContentType { get; private set; } = string.Empty;
    public long SizeBytes { get; private set; }
    public int SortOrder { get; private set; }

    /// <summary>The https address of a picture that stays on the developer's own site. Nothing is stored for it here.</summary>
    public string? ExternalUrl { get; private set; }

    private CatalogAsset() { }

    public static CatalogAsset Create(
        Guid tenantId,
        CatalogAssetOwnerKind ownerKind,
        Guid ownerId,
        CatalogAssetRole role,
        string fileName,
        string storageKey,
        string contentType,
        long sizeBytes,
        int sortOrder = 0) => new()
        {
            TenantId = tenantId,
            OwnerKind = ownerKind,
            OwnerId = ownerId,
            Role = role,
            FileName = Path.GetFileName(fileName).Trim(),
            StorageKey = storageKey,
            ContentType = contentType.Trim().ToLowerInvariant(),
            SizeBytes = sizeBytes,
            SortOrder = sortOrder
        };

    /// <summary>A photo of a unit that a price sheet only links to.</summary>
    public static CatalogAsset LinkPhoto(Guid tenantId, Guid unitId, string url, int sortOrder)
    {
        var asset = Create(tenantId, CatalogAssetOwnerKind.Unit, unitId, CatalogAssetRole.GalleryImage, $"photo-{sortOrder + 1}", string.Empty, "image/*", 0, sortOrder);
        asset.StorageKey = $"link/{asset.Id:N}";
        asset.ExternalUrl = url;
        return asset;
    }
}

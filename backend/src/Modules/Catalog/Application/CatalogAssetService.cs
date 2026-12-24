using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application;

public interface ICatalogAssetService
{
    Task<Result<PresignAssetResponse>> PresignAssetAsync(PresignAssetRequest request, CancellationToken ct = default);
    Task<Result<CatalogAssetDto>> AttachAssetAsync(AttachAssetRequest request, CancellationToken ct = default);
    Task<IReadOnlyList<CatalogAssetDto>> ListAssetsAsync(CatalogAssetOwnerKind ownerKind, Guid ownerId, CancellationToken ct = default);
    Task<Result> DeleteAssetAsync(Guid id, CancellationToken ct = default);
}

public sealed class CatalogAssetService(
    CatalogDbContext db,
    ITenantContext tenant,
    IDateTimeProvider clock,
    IObjectStorage storage) : ICatalogAssetService
{
    private const string StorageArea = "catalog";
    private const int MaxListSize = 200;

    public async Task<Result<PresignAssetResponse>> PresignAssetAsync(PresignAssetRequest request, CancellationToken ct = default)
    {
        var check = await ValidateAssetTargetAsync(request.OwnerKind, request.OwnerId, request.Role, request.ContentType, request.SizeBytes, ct);
        if (check.IsFailure)
        {
            return check.Error;
        }

        var tag = $"{request.OwnerKind}_{request.Role}";
        var key = AllowedFileRules.NewTenantKey(tenant.TenantId!.Value, StorageArea, tag, request.ContentType);
        var presigned = storage.CreateObjectUploadUrl(key, request.ContentType, clock.UtcNow);
        return new PresignAssetResponse(presigned.StorageKey, presigned.Url, presigned.Method, presigned.ExpiresAtUtc, presigned.RequiredHeaders);
    }

    public async Task<Result<CatalogAssetDto>> AttachAssetAsync(AttachAssetRequest request, CancellationToken ct = default)
    {
        var check = await ValidateAssetTargetAsync(request.OwnerKind, request.OwnerId, request.Role, request.ContentType, request.SizeBytes, ct);
        if (check.IsFailure)
        {
            return check.Error;
        }

        var tenantId = tenant.TenantId!.Value;
        var expectedPrefix = AllowedFileRules.TenantPrefix(tenantId, StorageArea);
        if (!request.StorageKey.StartsWith(expectedPrefix, StringComparison.Ordinal))
        {
            return CatalogErrors.InvalidStorageKey;
        }

        var stored = await storage.InspectObjectAsync(request.StorageKey, ct);
        if (stored is null || stored.SizeBytes <= 0)
        {
            return CatalogErrors.FileNotUploaded;
        }

        if (stored.SizeBytes > AllowedFileRules.MaxMediaBytes)
        {
            return CatalogErrors.FileTooLarge;
        }

        if (!AllowedFileRules.MatchesMagicBytes(stored.Head, request.ContentType))
        {
            return CatalogErrors.FileContentMismatch;
        }

        var effectiveOwnerId = request.OwnerKind == CatalogAssetOwnerKind.CompanyProfile ? tenantId : request.OwnerId;
        var asset = CatalogAsset.Create(
            tenantId, request.OwnerKind, effectiveOwnerId, request.Role,
            request.FileName, request.StorageKey, request.ContentType, stored.SizeBytes, request.SortOrder);

        db.CatalogAssets.Add(asset);
        db.AddAuditEntry(clock, new AuditEntry("CATALOG_ASSET_ATTACHED", nameof(CatalogAsset), asset.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { asset.OwnerKind, asset.OwnerId, asset.Role, asset.FileName, asset.SizeBytes })));
        await db.SaveChangesAsync(ct);

        return ToAssetDto(asset);
    }

    public async Task<IReadOnlyList<CatalogAssetDto>> ListAssetsAsync(CatalogAssetOwnerKind ownerKind, Guid ownerId, CancellationToken ct = default)
    {
        var effectiveOwnerId = ownerKind == CatalogAssetOwnerKind.CompanyProfile ? tenant.TenantId!.Value : ownerId;
        var items = await db.CatalogAssets.AsNoTracking()
            .Where(a => a.OwnerKind == ownerKind && a.OwnerId == effectiveOwnerId)
            .OrderBy(a => a.SortOrder)
            .ThenByDescending(a => a.CreatedAtUtc)
            .Take(MaxListSize)
            .ToListAsync(ct);

        return items.Select(ToAssetDto).ToList();
    }

    public async Task<Result> DeleteAssetAsync(Guid id, CancellationToken ct = default)
    {
        var asset = await db.CatalogAssets.FirstOrDefaultAsync(a => a.Id == id, ct);
        if (asset is null)
        {
            return Result.Failure(CatalogErrors.AssetNotFound);
        }

        db.CatalogAssets.Remove(asset);
        db.AddAuditEntry(clock, new AuditEntry("CATALOG_ASSET_DELETED", nameof(CatalogAsset), asset.Id.ToString(),
            AuditJson.Serialize(new { asset.OwnerKind, asset.OwnerId, asset.FileName }), null));
        await db.SaveChangesAsync(ct);
        if (asset.ExternalUrl is null)
        {
            await storage.DeleteObjectAsync(asset.StorageKey, ct);
        }

        return Result.Success();
    }

    private async Task<Result> ValidateAssetTargetAsync(
        CatalogAssetOwnerKind ownerKind, Guid ownerId, CatalogAssetRole role, string contentType, long sizeBytes, CancellationToken ct)
    {
        if (!Enum.IsDefined(ownerKind) || !Enum.IsDefined(role))
        {
            return Result.Failure(CatalogErrors.InvalidFileType);
        }

        if (sizeBytes <= 0 || sizeBytes > AllowedFileRules.MaxMediaBytes)
        {
            return Result.Failure(CatalogErrors.FileTooLarge);
        }

        var imageOnly = role is CatalogAssetRole.Logo or CatalogAssetRole.Cover or CatalogAssetRole.GalleryImage or CatalogAssetRole.FloorPlan;
        if (imageOnly && !AllowedFileRules.IsSupportedImage(contentType))
        {
            return Result.Failure(CatalogErrors.ImageRequired);
        }

        if (!AllowedFileRules.IsSupportedMediaOrDocument(contentType))
        {
            return Result.Failure(CatalogErrors.InvalidFileType);
        }

        var exists = ownerKind switch
        {
            CatalogAssetOwnerKind.CompanyProfile => true,
            CatalogAssetOwnerKind.Project => await db.Projects.AsNoTracking().AnyAsync(p => p.Id == ownerId, ct),
            CatalogAssetOwnerKind.Unit => await db.Units.AsNoTracking().AnyAsync(u => u.Id == ownerId, ct),
            CatalogAssetOwnerKind.Post => await db.Posts.AsNoTracking().AnyAsync(p => p.Id == ownerId, ct),
            _ => false
        };

        return exists ? Result.Success() : Result.Failure(ownerKind switch
        {
            CatalogAssetOwnerKind.Project => CatalogErrors.ProjectNotFound,
            CatalogAssetOwnerKind.Unit => CatalogErrors.UnitNotFound,
            CatalogAssetOwnerKind.Post => CatalogErrors.PostNotFound,
            _ => CatalogErrors.AssetNotFound
        });
    }

    private CatalogAssetDto ToAssetDto(CatalogAsset asset)
        => new(asset.Id, asset.OwnerKind, asset.OwnerId, asset.Role, asset.FileName, asset.ContentType, asset.SizeBytes,
            asset.SortOrder, PhotoLinks.UrlOf(storage, asset.StorageKey, asset.ExternalUrl, clock.UtcNow), asset.CreatedAtUtc);
}

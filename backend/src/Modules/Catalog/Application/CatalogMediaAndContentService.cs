using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Catalog.Application;

/// <summary>
/// Phase 8 Part 2 service: media/brochure assets (S3/RustFS/Local), developer posts,
/// special offers, and per-item brokerage visibility grants.
/// </summary>
public sealed class CatalogMediaAndContentService(
    CatalogDbContext db,
    ITenantContext tenant,
    IDateTimeProvider clock,
    IObjectStorage storage,
    ICompanyDirectory companies,
    IPermissionEvaluator permissions)
{
    private const string StorageArea = "catalog";

    // --- Media & Documents ---

    public async Task<Result<PresignAssetResponse>> PresignAssetAsync(PresignAssetRequest request, CancellationToken ct)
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

    public async Task<Result<CatalogAssetDto>> AttachAssetAsync(AttachAssetRequest request, CancellationToken ct)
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
            NewValuesJson: JsonSerializer.Serialize(new { asset.OwnerKind, asset.OwnerId, asset.Role, asset.FileName, asset.SizeBytes })));
        await db.SaveChangesAsync(ct);

        return ToAssetDto(asset);
    }

    public async Task<IReadOnlyList<CatalogAssetDto>> ListAssetsAsync(CatalogAssetOwnerKind ownerKind, Guid ownerId, CancellationToken ct)
    {
        var effectiveOwnerId = ownerKind == CatalogAssetOwnerKind.CompanyProfile ? tenant.TenantId!.Value : ownerId;
        var items = await db.CatalogAssets.AsNoTracking()
            .Where(a => a.OwnerKind == ownerKind && a.OwnerId == effectiveOwnerId)
            .OrderBy(a => a.SortOrder)
            .ThenByDescending(a => a.CreatedAtUtc)
            .ToListAsync(ct);

        return items.Select(ToAssetDto).ToList();
    }

    public async Task<Result> DeleteAssetAsync(Guid id, CancellationToken ct)
    {
        var asset = await db.CatalogAssets.FirstOrDefaultAsync(a => a.Id == id, ct);
        if (asset is null)
        {
            return Result.Failure(CatalogErrors.AssetNotFound);
        }

        db.CatalogAssets.Remove(asset);
        db.AddAuditEntry(clock, new AuditEntry("CATALOG_ASSET_DELETED", nameof(CatalogAsset), asset.Id.ToString(),
            JsonSerializer.Serialize(new { asset.OwnerKind, asset.OwnerId, asset.FileName }), null));
        await db.SaveChangesAsync(ct);
        await storage.DeleteObjectAsync(asset.StorageKey, ct);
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
            CatalogAssetOwnerKind.Project => await db.Projects.AnyAsync(p => p.Id == ownerId, ct),
            CatalogAssetOwnerKind.Unit => await db.Units.AnyAsync(u => u.Id == ownerId, ct),
            CatalogAssetOwnerKind.Post => await db.Posts.AnyAsync(p => p.Id == ownerId, ct),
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
            asset.SortOrder, storage.CreateObjectDownloadUrl(asset.StorageKey, clock.UtcNow).Url, asset.CreatedAtUtc);

    // --- Posts Management ---

    public async Task<IReadOnlyList<PostDto>> PostsAsync(PostStatus? status, Guid? projectId, CancellationToken ct)
    {
        var query = db.Posts.AsNoTracking();
        if (status.HasValue)
        {
            query = query.Where(p => p.Status == status.Value);
        }

        if (projectId.HasValue)
        {
            query = query.Where(p => p.ProjectId == projectId.Value);
        }

        return await ProjectPostDtos(query.OrderByDescending(p => p.CreatedAtUtc)).ToListAsync(ct);
    }

    public async Task<Result<PostDto>> PostAsync(Guid id, CancellationToken ct)
        => await ProjectPostDtos(db.Posts.AsNoTracking().Where(p => p.Id == id)).FirstOrDefaultAsync(ct) is { } dto
            ? dto
            : CatalogErrors.PostNotFound;

    public async Task<Result<PostDto>> CreatePostAsync(SavePostRequest request, CancellationToken ct)
    {
        var linked = await ValidatePostLinksAsync(request.ProjectId, request.UnitId, ct);
        if (linked.IsFailure)
        {
            return linked.Error;
        }

        var post = Post.Create(tenant.TenantId!.Value, request.ToDetails());
        db.Posts.Add(post);
        db.AddAuditEntry(clock, new AuditEntry("POST_CREATED", nameof(Post), post.Id.ToString(),
            NewValuesJson: JsonSerializer.Serialize(new { post.Title, post.Type, post.ProjectId, post.UnitId })));
        await db.SaveChangesAsync(ct);
        return await PostAsync(post.Id, ct);
    }

    public async Task<Result<PostDto>> UpdatePostAsync(Guid id, SavePostRequest request, CancellationToken ct)
    {
        var post = await db.Posts.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (post is null)
        {
            return CatalogErrors.PostNotFound;
        }

        var linked = await ValidatePostLinksAsync(request.ProjectId, request.UnitId, ct);
        if (linked.IsFailure)
        {
            return linked.Error;
        }

        if (request.RowVersion is not null)
        {
            db.Entry(post).Property(nameof(Post.RowVersion)).OriginalValue = request.RowVersion;
        }

        var before = new { post.Title, post.Type, post.ProjectId, post.UnitId };
        post.Update(request.ToDetails());
        db.AddAuditEntry(clock, new AuditEntry("POST_UPDATED", nameof(Post), post.Id.ToString(),
            JsonSerializer.Serialize(before), JsonSerializer.Serialize(new { post.Title, post.Type, post.ProjectId, post.UnitId })));

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return CatalogErrors.ProjectChanged;
        }

        return await PostAsync(post.Id, ct);
    }

    public async Task<Result<PostDto>> SetPostStatusAsync(Guid id, SetPostStatusRequest request, CancellationToken ct)
    {
        if (!Enum.IsDefined(request.Status))
        {
            return Error.Validation("VALIDATION_FAILED", "Unknown post status.");
        }

        var post = await db.Posts.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (post is null)
        {
            return CatalogErrors.PostNotFound;
        }

        var now = clock.UtcNow;
        if (request.Status == PostStatus.Scheduled && (request.ScheduledForUtc is null || request.ScheduledForUtc.Value <= now))
        {
            return CatalogErrors.InvalidSchedule;
        }

        var before = new { post.Status, post.ScheduledForUtc };
        post.SetStatus(request.Status, request.ScheduledForUtc, now);
        db.AddAuditEntry(clock, new AuditEntry("POST_STATUS_CHANGED", nameof(Post), post.Id.ToString(),
            JsonSerializer.Serialize(before), JsonSerializer.Serialize(new { post.Status, post.ScheduledForUtc })));
        if (request.Status == PostStatus.Published && post.ProjectId is { } pid)
        {
            db.AddOutboxEvent(new ProjectUpdatedEvent(Guid.CreateVersion7(), now, pid, "post", 0));
        }

        await db.SaveChangesAsync(ct);
        return await PostAsync(post.Id, ct);
    }

    public async Task<Result<PostDto>> SetPostVisibilityAsync(Guid id, SetVisibilityRequest request, CancellationToken ct)
    {
        var post = await db.Posts.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (post is null)
        {
            return CatalogErrors.PostNotFound;
        }

        var earlyAccess = request.Mode == VisibilityMode.PlatformVipEarlyAccess;
        if (!Enum.IsDefined(request.Mode) || (earlyAccess && request.DurationHours is not (24 or 48)))
        {
            return CatalogErrors.InvalidDuration;
        }

        var needsToggle = earlyAccess || (post.VisibilityMode == VisibilityMode.PlatformVipEarlyAccess && request.Mode == VisibilityMode.Public);
        var allowed = (needsToggle && await HasAsync(P.Visibility.EarlyAccessToggle, ct))
            || (!earlyAccess && await HasAsync(P.Visibility.ManageMode, ct));
        if (!allowed)
        {
            return CatalogErrors.Forbidden;
        }

        var before = new { post.VisibilityMode, post.EarlyAccessEndsAtUtc };
        post.SetVisibility(request.Mode, earlyAccess ? clock.UtcNow.AddHours(request.DurationHours!.Value) : null);
        db.AddAuditEntry(clock, new AuditEntry("VISIBILITY_CHANGED", nameof(Post), post.Id.ToString(),
            JsonSerializer.Serialize(before), JsonSerializer.Serialize(new { post.VisibilityMode, post.EarlyAccessEndsAtUtc })));
        await db.SaveChangesAsync(ct);
        return await PostAsync(post.Id, ct);
    }

    public async Task<Result> DeletePostAsync(Guid id, CancellationToken ct)
    {
        var post = await db.Posts.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (post is null)
        {
            return Result.Failure(CatalogErrors.PostNotFound);
        }

        db.Posts.Remove(post);
        db.AddAuditEntry(clock, new AuditEntry("POST_DELETED", nameof(Post), post.Id.ToString(),
            JsonSerializer.Serialize(new { post.Title }), null));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    private async Task<Result> ValidatePostLinksAsync(Guid? projectId, Guid? unitId, CancellationToken ct)
    {
        if (projectId.HasValue && !await db.Projects.AnyAsync(p => p.Id == projectId.Value, ct))
        {
            return Result.Failure(CatalogErrors.ProjectNotFound);
        }

        if (unitId.HasValue && !await db.Units.AnyAsync(u => u.Id == unitId.Value && (!projectId.HasValue || u.ProjectId == projectId.Value), ct))
        {
            return Result.Failure(CatalogErrors.UnitNotFound);
        }

        return Result.Success();
    }

    private IQueryable<PostDto> ProjectPostDtos(IQueryable<Post> query)
        => query.Select(p => new PostDto(
            p.Id, p.Title, p.Body, p.Type, p.Status, p.VisibilityMode, p.EarlyAccessEndsAtUtc,
            p.ProjectId, p.ProjectId == null ? null : db.Projects.Where(pr => pr.Id == p.ProjectId).Select(pr => pr.Name).FirstOrDefault(),
            p.UnitId, p.UnitId == null ? null : db.Units.Where(u => u.Id == p.UnitId).Select(u => u.Code).FirstOrDefault(),
            p.ScheduledForUtc, p.PublishedAtUtc, p.CreatedAtUtc, p.RowVersion));

    // --- Special Offers ---

    public async Task<IReadOnlyList<UnitOfferDto>> OffersAsync(Guid? projectId, Guid? unitId, CancellationToken ct)
    {
        var query = db.UnitOffers.AsNoTracking();
        if (projectId.HasValue)
        {
            query = query.Where(o => o.ProjectId == projectId.Value);
        }

        if (unitId.HasValue)
        {
            query = query.Where(o => o.UnitId == unitId.Value);
        }

        return await ProjectOfferDtos(query.OrderByDescending(o => o.IsActive).ThenByDescending(o => o.CreatedAtUtc)).ToListAsync(ct);
    }

    public async Task<Result<UnitOfferDto>> CreateOfferAsync(SaveOfferRequest request, CancellationToken ct)
    {
        if (!await db.Projects.AnyAsync(p => p.Id == request.ProjectId, ct))
        {
            return CatalogErrors.ProjectNotFound;
        }

        if (request.UnitId.HasValue && !await db.Units.AnyAsync(u => u.Id == request.UnitId.Value && u.ProjectId == request.ProjectId, ct))
        {
            return CatalogErrors.UnitNotFound;
        }

        var offer = UnitOffer.Create(tenant.TenantId!.Value, request.ProjectId, request.UnitId, request.ToDetails());
        db.UnitOffers.Add(offer);
        db.AddAuditEntry(clock, new AuditEntry("OFFER_CREATED", nameof(UnitOffer), offer.Id.ToString(),
            NewValuesJson: JsonSerializer.Serialize(new { offer.ProjectId, offer.UnitId, offer.Title, offer.DiscountPercent, offer.OfferPrice })));
        db.AddOutboxEvent(new ProjectUpdatedEvent(Guid.CreateVersion7(), clock.UtcNow, offer.ProjectId, "offer", offer.UnitId.HasValue ? 1 : 0));
        await db.SaveChangesAsync(ct);

        return (await ProjectOfferDtos(db.UnitOffers.AsNoTracking().Where(o => o.Id == offer.Id)).FirstAsync(ct));
    }

    public async Task<Result<UnitOfferDto>> UpdateOfferAsync(Guid id, SaveOfferRequest request, CancellationToken ct)
    {
        var offer = await db.UnitOffers.FirstOrDefaultAsync(o => o.Id == id, ct);
        if (offer is null)
        {
            return CatalogErrors.OfferNotFound;
        }

        var before = new { offer.Title, offer.DiscountPercent, offer.DiscountAmount, offer.OfferPrice, offer.EndsAtUtc };
        offer.Update(request.ToDetails());
        db.AddAuditEntry(clock, new AuditEntry("OFFER_UPDATED", nameof(UnitOffer), offer.Id.ToString(),
            JsonSerializer.Serialize(before), JsonSerializer.Serialize(new { offer.Title, offer.DiscountPercent, offer.DiscountAmount, offer.OfferPrice, offer.EndsAtUtc })));
        await db.SaveChangesAsync(ct);

        return await ProjectOfferDtos(db.UnitOffers.AsNoTracking().Where(o => o.Id == offer.Id)).FirstAsync(ct);
    }

    public async Task<Result<UnitOfferDto>> StopOfferAsync(Guid id, CancellationToken ct)
    {
        var offer = await db.UnitOffers.FirstOrDefaultAsync(o => o.Id == id, ct);
        if (offer is null)
        {
            return CatalogErrors.OfferNotFound;
        }

        offer.Stop();
        db.AddAuditEntry(clock, new AuditEntry("OFFER_STOPPED", nameof(UnitOffer), offer.Id.ToString()));
        await db.SaveChangesAsync(ct);
        return await ProjectOfferDtos(db.UnitOffers.AsNoTracking().Where(o => o.Id == offer.Id)).FirstAsync(ct);
    }

    public async Task<Result> DeleteOfferAsync(Guid id, CancellationToken ct)
    {
        var offer = await db.UnitOffers.FirstOrDefaultAsync(o => o.Id == id, ct);
        if (offer is null)
        {
            return Result.Failure(CatalogErrors.OfferNotFound);
        }

        db.UnitOffers.Remove(offer);
        db.AddAuditEntry(clock, new AuditEntry("OFFER_DELETED", nameof(UnitOffer), offer.Id.ToString()));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    private IQueryable<UnitOfferDto> ProjectOfferDtos(IQueryable<UnitOffer> query)
        => query.Select(o => new UnitOfferDto(
            o.Id, o.ProjectId, db.Projects.Where(p => p.Id == o.ProjectId).Select(p => p.Name).FirstOrDefault() ?? string.Empty,
            o.UnitId, o.UnitId == null ? null : db.Units.Where(u => u.Id == o.UnitId).Select(u => u.Code).FirstOrDefault(),
            o.Title, o.Description, o.DiscountPercent, o.DiscountAmount, o.OfferPrice,
            o.StartsAtUtc, o.EndsAtUtc, o.IsActive, o.CreatedAtUtc));

    // --- Specific Item Brokerage Visibility Grants ---

    public async Task<IReadOnlyList<VisibilityGrantDto>> GrantsAsync(VisibilityTargetKind targetKind, Guid targetId, CancellationToken ct)
    {
        var grants = await db.VisibilityGrants.AsNoTracking()
            .Where(g => g.TargetKind == targetKind && g.TargetId == targetId)
            .ToListAsync(ct);
        if (grants.Count == 0)
        {
            return [];
        }

        var brokerages = (await companies.GetBrokeragesAsync(grants.Select(g => g.BrokerageTenantId).Distinct().ToList(), ct))
            .ToDictionary(c => c.Id);
        return grants
            .Where(g => brokerages.ContainsKey(g.BrokerageTenantId))
            .Select(g =>
            {
                var c = brokerages[g.BrokerageTenantId];
                return new VisibilityGrantDto(g.Id, g.TargetKind, g.TargetId, c.Id, c.Name, c.IsPlatformVip, g.GrantedAtUtc);
            })
            .OrderBy(g => g.BrokerageName)
            .ToList();
    }

    public async Task<Result<VisibilityGrantDto>> AddGrantAsync(AddVisibilityGrantRequest request, CancellationToken ct)
    {
        if (!Enum.IsDefined(request.TargetKind))
        {
            return Error.Validation("VALIDATION_FAILED", "Invalid visibility grant target.");
        }

        var targetExists = request.TargetKind == VisibilityTargetKind.Project
            ? await db.Projects.AnyAsync(p => p.Id == request.TargetId, ct)
            : await db.Units.AnyAsync(u => u.Id == request.TargetId, ct);
        if (!targetExists)
        {
            return request.TargetKind == VisibilityTargetKind.Project ? CatalogErrors.ProjectNotFound : CatalogErrors.UnitNotFound;
        }

        var brokerages = await companies.GetBrokeragesAsync([request.BrokerageId], ct);
        if (brokerages.Count == 0)
        {
            return CatalogErrors.BrokerageNotFound;
        }

        var brokerage = brokerages[0];
        var existing = await db.VisibilityGrants.AsNoTracking()
            .FirstOrDefaultAsync(g => g.TargetKind == request.TargetKind && g.TargetId == request.TargetId && g.BrokerageTenantId == request.BrokerageId, ct);
        if (existing is not null)
        {
            return new VisibilityGrantDto(existing.Id, existing.TargetKind, existing.TargetId, brokerage.Id, brokerage.Name, brokerage.IsPlatformVip, existing.GrantedAtUtc);
        }

        var grant = new VisibilityGrant
        {
            TenantId = tenant.TenantId!.Value,
            TargetKind = request.TargetKind,
            TargetId = request.TargetId,
            BrokerageTenantId = request.BrokerageId,
            GrantedAtUtc = clock.UtcNow
        };
        db.VisibilityGrants.Add(grant);
        db.AddAuditEntry(clock, new AuditEntry("VISIBILITY_GRANT_ADDED", nameof(VisibilityGrant), grant.Id.ToString(),
            NewValuesJson: JsonSerializer.Serialize(new { grant.TargetKind, grant.TargetId, grant.BrokerageTenantId })));
        await db.SaveChangesAsync(ct);

        return new VisibilityGrantDto(grant.Id, grant.TargetKind, grant.TargetId, brokerage.Id, brokerage.Name, brokerage.IsPlatformVip, grant.GrantedAtUtc);
    }

    public async Task<Result> RemoveGrantAsync(Guid id, CancellationToken ct)
    {
        var grant = await db.VisibilityGrants.FirstOrDefaultAsync(g => g.Id == id, ct);
        if (grant is null)
        {
            return Result.Failure(CatalogErrors.GrantNotFound);
        }

        db.VisibilityGrants.Remove(grant);
        db.AddAuditEntry(clock, new AuditEntry("VISIBILITY_GRANT_REMOVED", nameof(VisibilityGrant), grant.Id.ToString(),
            JsonSerializer.Serialize(new { grant.TargetKind, grant.TargetId, grant.BrokerageTenantId }), null));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    private Task<bool> HasAsync(string permission, CancellationToken ct)
        => permissions.HasPermissionAsync(tenant.UserId!.Value, tenant.TenantId, tenant.ActorType, tenant.CompanyType, permission, ct);
}

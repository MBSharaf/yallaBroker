using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Marketplace.Application;

public interface IMarketplaceSavedService
{
    Task<SavedCatalogResponse> ListAsync(CancellationToken ct = default);
    Task<int> CountAsync(CancellationToken ct = default);
    Task<Result> SaveAsync(SaveItemRequest request, CancellationToken ct = default);
    Task<Result> RemoveAsync(SavedTargetKind targetKind, Guid targetId, CancellationToken ct = default);
}

public sealed class MarketplaceSavedService(
    MarketplaceDbContext db,
    IMarketplaceCatalogReader catalog,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IMarketplaceSavedService
{
    public async Task<SavedCatalogResponse> ListAsync(CancellationToken ct = default)
    {
        if (!TryGetBroker(out var tenantId, out var userId))
        {
            return new SavedCatalogResponse([], []);
        }

        var saved = await db.SavedItems.AsNoTracking()
            .Where(s => s.TenantId == tenantId && s.UserId == userId)
            .OrderByDescending(s => s.SavedAtUtc)
            .Select(s => new { s.TargetKind, s.TargetId })
            .ToListAsync(ct);

        var projectIds = saved.Where(s => s.TargetKind == SavedTargetKind.Project).Select(s => s.TargetId).ToArray();
        var unitIds = saved.Where(s => s.TargetKind == SavedTargetKind.Unit).Select(s => s.TargetId).ToArray();

        // Hydrate strictly through Dual-Layer Catalog reader so revoked VIP / deleted / suspended items never leak!
        var projects = await catalog.GetProjectsByIdsAsync(projectIds, ct);
        var units = await catalog.GetUnitsByIdsAsync(unitIds, ct);

        return new SavedCatalogResponse(projects, units);
    }

    public async Task<int> CountAsync(CancellationToken ct = default)
    {
        if (!TryGetBroker(out var tenantId, out var userId))
        {
            return 0;
        }

        return await db.SavedItems.AsNoTracking()
            .CountAsync(s => s.TenantId == tenantId && s.UserId == userId, ct);
    }

    public async Task<Result> SaveAsync(SaveItemRequest request, CancellationToken ct = default)
    {
        if (!TryGetBroker(out var tenantId, out var userId))
        {
            return Result.Failure(MarketplaceErrors.Forbidden);
        }

        // Security gate: MUST prove target is currently visible to this brokerage before saving (prevents IDOR & VIP probing!)
        var visible = request.TargetKind == SavedTargetKind.Project
            ? await catalog.IsProjectVisibleAsync(request.TargetId, ct)
            : await catalog.IsUnitVisibleForSavingAsync(request.TargetId, ct);

        if (!visible)
        {
            return Result.Failure(MarketplaceErrors.TargetNotFound);
        }

        var exists = await db.SavedItems.AsNoTracking()
            .AnyAsync(s => s.TenantId == tenantId && s.UserId == userId
                && s.TargetKind == request.TargetKind && s.TargetId == request.TargetId, ct);

        if (exists)
        {
            return Result.Success();
        }

        var now = clock.UtcNow;
        db.SavedItems.Add(SavedItem.Create(tenantId, userId, request.TargetKind, request.TargetId, now));
        var kindLabel = request.TargetKind == SavedTargetKind.Project ? "Project" : "Unit";
        db.ActivityLogs.Add(ActivityLog.Create(
            tenantId, userId, tenantContext.ActorType, "ITEM_SAVED", kindLabel, request.TargetId.ToString(),
            $"Saved {kindLabel.ToLowerInvariant()} to personal bookmarks.", now));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> RemoveAsync(SavedTargetKind targetKind, Guid targetId, CancellationToken ct = default)
    {
        if (!TryGetBroker(out var tenantId, out var userId))
        {
            return Result.Failure(MarketplaceErrors.Forbidden);
        }

        await db.SavedItems
            .Where(s => s.TenantId == tenantId && s.UserId == userId
                && s.TargetKind == targetKind && s.TargetId == targetId)
            .ExecuteDeleteAsync(ct);

        return Result.Success();
    }

    private bool TryGetBroker(out Guid tenantId, out Guid userId)
    {
        if (tenantContext is { IsAuthenticated: true, CompanyType: CompanyType.Brokerage, TenantId: { } tId, UserId: { } uId })
        {
            tenantId = tId;
            userId = uId;
            return true;
        }

        tenantId = Guid.Empty;
        userId = Guid.Empty;
        return false;
    }
}

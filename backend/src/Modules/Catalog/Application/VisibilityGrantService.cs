using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application;

public interface IVisibilityGrantService
{
    Task<IReadOnlyList<VisibilityGrantDto>> GrantsAsync(VisibilityTargetKind targetKind, Guid targetId, CancellationToken ct = default);
    Task<Result<VisibilityGrantDto>> AddGrantAsync(AddVisibilityGrantRequest request, CancellationToken ct = default);
    Task<Result> RemoveGrantAsync(Guid id, CancellationToken ct = default);
}

public sealed class VisibilityGrantService(
    CatalogDbContext db,
    ITenantContext tenant,
    IDateTimeProvider clock,
    ICompanyDirectory companies) : IVisibilityGrantService
{
    private const int MaxGrantsList = 500;

    public async Task<IReadOnlyList<VisibilityGrantDto>> GrantsAsync(VisibilityTargetKind targetKind, Guid targetId, CancellationToken ct = default)
    {
        var grants = await db.VisibilityGrants.AsNoTracking()
            .Where(g => g.TargetKind == targetKind && g.TargetId == targetId)
            .OrderByDescending(g => g.GrantedAtUtc)
            .Take(MaxGrantsList)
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

    public async Task<Result<VisibilityGrantDto>> AddGrantAsync(AddVisibilityGrantRequest request, CancellationToken ct = default)
    {
        if (!Enum.IsDefined(request.TargetKind))
        {
            return Error.Validation("VALIDATION_FAILED", "Invalid visibility grant target.");
        }

        var targetExists = request.TargetKind == VisibilityTargetKind.Project
            ? await db.Projects.AsNoTracking().AnyAsync(p => p.Id == request.TargetId, ct)
            : await db.Units.AsNoTracking().AnyAsync(u => u.Id == request.TargetId, ct);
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
            NewValuesJson: AuditJson.Serialize(new { grant.TargetKind, grant.TargetId, grant.BrokerageTenantId })));
        await db.SaveChangesAsync(ct);

        return new VisibilityGrantDto(grant.Id, grant.TargetKind, grant.TargetId, brokerage.Id, brokerage.Name, brokerage.IsPlatformVip, grant.GrantedAtUtc);
    }

    public async Task<Result> RemoveGrantAsync(Guid id, CancellationToken ct = default)
    {
        var grant = await db.VisibilityGrants.FirstOrDefaultAsync(g => g.Id == id, ct);
        if (grant is null)
        {
            return Result.Failure(CatalogErrors.GrantNotFound);
        }

        db.VisibilityGrants.Remove(grant);
        db.AddAuditEntry(clock, new AuditEntry("VISIBILITY_GRANT_REMOVED", nameof(VisibilityGrant), grant.Id.ToString(),
            AuditJson.Serialize(new { grant.TargetKind, grant.TargetId, grant.BrokerageTenantId }), null));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }
}

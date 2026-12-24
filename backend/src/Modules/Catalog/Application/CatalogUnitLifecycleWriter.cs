using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application;

/// <summary>
/// Atomic Catalog adapter for CRM Deals (PART 7.5 + PART 7.8 + FR-25).
/// Synchronizes cat.Units availability (Reserved / Sold) using atomic conditional SQL updates + ROWVERSION,
/// preventing double-reservation under concurrent deal transitions and logging full UnitStatusHistory + AuditLogs.
/// </summary>
public sealed class CatalogUnitLifecycleWriter(
    CatalogDbContext db,
    ITenantContext tenant,
    IDateTimeProvider clock) : ICatalogUnitLifecycleWriter
{
    public async Task<Result<CrmCatalogProjectSnapshot>> GetDeveloperProjectAsync(
        Guid developerTenantId,
        Guid projectId,
        CancellationToken ct = default)
    {
        var project = await db.Projects.AsNoTracking()
            .Where(p => p.Id == projectId && p.TenantId == developerTenantId)
            .Select(p => new CrmCatalogProjectSnapshot(p.Id, p.TenantId, p.Name))
            .FirstOrDefaultAsync(ct);

        return project is null
            ? Error.NotFound("PROJECT_NOT_FOUND", "Project not found for this developer.")
            : Result<CrmCatalogProjectSnapshot>.Success(project);
    }

    public async Task<Result<CrmCatalogUnitSnapshot>> GetDeveloperUnitAsync(
        Guid developerTenantId,
        Guid unitId,
        CancellationToken ct = default)
    {
        var unit = await db.Units.AsNoTracking()
            .Where(u => u.Id == unitId && u.TenantId == developerTenantId)
            .Select(u => new CrmCatalogUnitSnapshot(
                u.Id,
                u.ProjectId,
                u.TenantId,
                u.Project!.Name,
                u.Code,
                u.Price,
                u.CurrencyCode,
                (byte)u.Status,
                u.RowVersion,
                (byte)u.Type,
                u.CommissionPercent))
            .FirstOrDefaultAsync(ct);

        return unit is null
            ? Error.NotFound("UNIT_NOT_FOUND", "Unit not found for this developer.")
            : Result<CrmCatalogUnitSnapshot>.Success(unit);
    }

    public async Task<Result> SyncUnitStatusForDealAsync(
        Guid developerTenantId,
        Guid unitId,
        byte targetUnitStatus,
        bool allowFromReserved,
        byte[]? expectedRowVersion,
        string dealReference,
        CancellationToken ct = default)
    {
        var target = (UnitStatus)targetUnitStatus;
        if (target is not (UnitStatus.Available or UnitStatus.Reserved or UnitStatus.Sold))
        {
            return Result.Success();
        }

        var unit = await db.Units.AsNoTracking()
            .Where(u => u.Id == unitId && u.TenantId == developerTenantId)
            .Select(u => new { u.Id, u.ProjectId, u.Status, u.RowVersion })
            .FirstOrDefaultAsync(ct);

        if (unit is null)
        {
            return Result.Failure(Error.NotFound("UNIT_NOT_FOUND", "Unit not found for this developer."));
        }

        if (expectedRowVersion is { Length: > 0 } && !unit.RowVersion.AsSpan().SequenceEqual(expectedRowVersion))
        {
            return Result.Failure(CatalogErrors.UnitChanged);
        }

        // A hold that ends frees the unit only if nobody sold or stopped it in the meantime.
        if (target == UnitStatus.Available && unit.Status != UnitStatus.Reserved)
        {
            return Result.Success();
        }

        if (target == UnitStatus.Reserved && unit.Status == UnitStatus.Reserved && allowFromReserved)
        {
            return Result.Success();
        }

        if (target == UnitStatus.Reserved && unit.Status != UnitStatus.Available)
        {
            return Result.Failure(Error.Conflict("UNIT_ALREADY_LOCKED", "This unit is no longer available and cannot be reserved again."));
        }

        if (target == UnitStatus.Sold)
        {
            var canSell = unit.Status == UnitStatus.Available || (allowFromReserved && unit.Status == UnitStatus.Reserved);
            if (!canSell)
            {
                return Result.Failure(Error.Conflict("UNIT_ALREADY_LOCKED", "This unit is already locked or sold by another transaction."));
            }
        }

        var now = clock.UtcNow;
        var currentStatus = unit.Status;

        // Atomic conditional UPDATE: under parallel requests for the same unit, SQL guarantees ONLY ONE wins!
        int updated;
        if (db.Database.IsSqlServer())
        {
            updated = await db.Units
                .Where(u => u.Id == unitId
                    && u.TenantId == developerTenantId
                    && u.Status == currentStatus
                    && u.RowVersion == unit.RowVersion)
                .ExecuteUpdateAsync(
                    set => set
                        .SetProperty(u => u.Status, target)
                        .SetProperty(u => u.UpdatedAtUtc, now)
                        .SetProperty(u => u.UpdatedByUserId, tenant.UserId),
                    ct);
        }
        else
        {
            var nextVersion = Guid.CreateVersion7().ToByteArray();
            updated = await db.Units
                .Where(u => u.Id == unitId
                    && u.TenantId == developerTenantId
                    && u.Status == currentStatus)
                .ExecuteUpdateAsync(
                    set => set
                        .SetProperty(u => u.Status, target)
                        .SetProperty(u => u.RowVersion, nextVersion)
                        .SetProperty(u => u.UpdatedAtUtc, now)
                        .SetProperty(u => u.UpdatedByUserId, tenant.UserId),
                    ct);
        }

        if (updated != 1)
        {
            return Result.Failure(Error.Conflict("UNIT_ALREADY_LOCKED", "Another deal reserved or modified this unit concurrently."));
        }

        db.UnitStatusHistory.Add(new UnitStatusChange
        {
            TenantId = developerTenantId,
            UnitId = unitId,
            OldStatus = currentStatus,
            NewStatus = target,
            Source = ChangeSource.Manual,
            ChangedByUserId = tenant.UserId,
            ChangedAtUtc = now
        });

        db.AddAuditEntry(clock, new AuditEntry(
            "DEAL_SYNCED_UNIT_STATUS",
            nameof(Unit),
            unitId.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { Status = currentStatus }),
            NewValuesJson: AuditJson.Serialize(new { Status = target, DealReference = dealReference })));

        db.AddOutboxEvent(new ProjectUpdatedEvent(
            Guid.CreateVersion7(),
            now,
            unit.ProjectId,
            "status",
            1,
            unitId,
            NewStatus: (byte)target));

        await db.SaveChangesAsync(ct);
        return Result.Success();
    }
}

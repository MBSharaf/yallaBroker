using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Shared.Abstractions;
using Platform.Shared.Entities;

namespace Platform.Infrastructure.Persistence.Interceptors;

public sealed class AuditAndSoftDeleteInterceptor(
    ITenantContext tenantContext,
    IDateTimeProvider dateTimeProvider) : SaveChangesInterceptor
{
    public override InterceptionResult<int> SavingChanges(
        DbContextEventData eventData,
        InterceptionResult<int> result)
    {
        ApplyRules(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        ApplyRules(eventData.Context);
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    private void ApplyRules(DbContext? context)
    {
        if (context is null)
        {
            return;
        }

        var utcNow = dateTimeProvider.UtcNow;
        var currentUserId = tenantContext.UserId;

        foreach (var entry in context.ChangeTracker.Entries())
        {
            // Hard immutability guard for AuditLogs (BR-18)
            if (entry.Entity is AuditLog && entry.State is EntityState.Modified or EntityState.Deleted)
            {
                throw new InvalidOperationException("AuditLogs are strictly append-only and cannot be modified or deleted.");
            }

            // Automatic Soft Delete conversion
            if (entry.Entity is ISoftDeletable softDeletable && entry.State == EntityState.Deleted)
            {
                entry.State = EntityState.Modified;
                softDeletable.IsDeleted = true;
                softDeletable.DeletedAtUtc = utcNow;
                softDeletable.DeletedByUserId = currentUserId;
            }

            // Automatic Audit Timestamps
            if (entry.Entity is IAuditableEntity auditable)
            {
                if (entry.State == EntityState.Added)
                {
                    if (auditable.CreatedAtUtc == default)
                    {
                        auditable.CreatedAtUtc = utcNow;
                    }

                    auditable.CreatedByUserId ??= currentUserId;
                }
                else if (entry.State == EntityState.Modified)
                {
                    auditable.UpdatedAtUtc = utcNow;
                    auditable.UpdatedByUserId = currentUserId;
                }
            }

            // Non-SQL Server (SQLite test provider) deterministic RowVersion bump
            if (entry.Entity is IHasRowVersion versioned &&
                !context.Database.IsSqlServer() &&
                entry.State is EntityState.Added or EntityState.Modified)
            {
                versioned.RowVersion = Guid.CreateVersion7().ToByteArray();
            }
        }
    }
}

using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Catalog.Application;

public sealed class CompanyProjectCounter(CatalogDbContext db, TenantContext tenantContext) : ICompanyProjectCounter
{
    public async Task<IReadOnlyDictionary<Guid, CompanyCount>> CountAsync(Guid? companyId, DateOnly addedInMonth, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var from = addedInMonth.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = from.AddMonths(1);

        // Deleted projects too: they were added in that month all the same.
        return await db.Projects.AsNoTracking().IgnoreQueryFilters()
            .Where(p => companyId == null || p.TenantId == companyId)
            .GroupBy(p => p.TenantId)
            .Select(g => new
            {
                g.Key,
                Used = g.Count(p => !p.IsDeleted),
                Added = g.Count(p => p.CreatedAtUtc >= from && p.CreatedAtUtc < to)
            })
            .ToDictionaryAsync(g => g.Key, g => new CompanyCount(g.Used, g.Added), cancellationToken);
    }
}

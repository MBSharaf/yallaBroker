using Microsoft.EntityFrameworkCore;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Identity.Application;

/// <summary>
/// Read-only audience lookup owned by Identity for Notifications fan-out.
/// Uses temporary system bypass exclusively to read active approved-company users without exposing PII.
/// </summary>
public sealed class NotificationAudienceDirectory(
    IdentityDbContext db,
    TenantContext tenantContext) : INotificationAudienceDirectory
{
    public async Task<IReadOnlyList<AudienceRecipient>> GetActiveUsersByCompaniesAsync(
        IReadOnlyCollection<Guid> companyIds,
        CancellationToken cancellationToken = default)
    {
        if (companyIds.Count == 0)
        {
            return [];
        }

        var distinct = companyIds.Distinct().ToArray();
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        return await db.Users.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted
                && u.Status == UserStatus.Active
                && u.CompanyId != null
                && distinct.Contains(u.CompanyId.Value)
                && u.Company != null
                && !u.Company.IsDeleted
                && u.Company.Status == CompanyStatus.Approved)
            .Select(u => new AudienceRecipient(u.Id, u.CompanyId, u.Company!.IsPlatformVip))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<AudienceRecipient>> GetAllApprovedBrokerageUsersAsync(
        bool vipOnly,
        CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var query = db.Users.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted
                && u.Status == UserStatus.Active
                && u.CompanyId != null
                && u.Company != null
                && !u.Company.IsDeleted
                && u.Company.CompanyType == CompanyType.Brokerage
                && u.Company.Status == CompanyStatus.Approved);

        if (vipOnly)
        {
            query = query.Where(u => u.Company!.IsPlatformVip);
        }

        return await query
            .Select(u => new AudienceRecipient(u.Id, u.CompanyId, u.Company!.IsPlatformVip))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<AudienceRecipient>> GetAllApprovedCompanyUsersAsync(
        CompanyType? companyTypeFilter = null,
        CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var query = db.Users.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted
                && u.Status == UserStatus.Active
                && u.CompanyId != null
                && u.Company != null
                && !u.Company.IsDeleted
                && u.Company.Status == CompanyStatus.Approved);

        if (companyTypeFilter.HasValue)
        {
            query = query.Where(u => u.Company!.CompanyType == companyTypeFilter.Value);
        }

        return await query
            .Select(u => new AudienceRecipient(u.Id, u.CompanyId, u.Company!.IsPlatformVip))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<AudienceRecipient>> GetCompanyOwnerUsersAsync(
        Guid companyId,
        CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        return await db.Users.AsNoTracking().IgnoreQueryFilters()
            .Where(u => !u.IsDeleted
                && u.Status == UserStatus.Active
                && u.CompanyId == companyId
                && u.IsCompanyOwner
                && u.Company != null
                && !u.Company.IsDeleted)
            .Select(u => new AudienceRecipient(u.Id, u.CompanyId, u.Company!.IsPlatformVip))
            .ToListAsync(cancellationToken);
    }

    public async Task<bool> IsApprovedDeveloperAsync(Guid companyId, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        return await db.Companies.AsNoTracking().IgnoreQueryFilters()
            .AnyAsync(c => !c.IsDeleted
                && c.Id == companyId
                && c.CompanyType == CompanyType.Developer
                && c.Status == CompanyStatus.Approved, cancellationToken);
    }
}

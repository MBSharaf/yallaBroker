using Microsoft.EntityFrameworkCore;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Identity.Application;

public sealed class CompanyBillingProfileReader(IdentityDbContext db, TenantContext tenantContext) : ICompanyBillingProfileReader
{
    public async Task<CompanyBillingProfile?> GetAsync(Guid companyId, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        return await db.Companies.AsNoTracking()
            .Where(c => c.Id == companyId)
            .Select(c => new CompanyBillingProfile(
                c.CompanyType, c.CountryCode, c.Name, c.ContactPersonName, c.OfficialEmail, c.PhoneNumber, c.Address, c.VerifiedAtUtc))
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ListedCompany>> ListAsync(CompanyType? type, string? search, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var query = db.Companies.AsNoTracking()
            .Where(c => (c.Status == CompanyStatus.Approved || c.Status == CompanyStatus.Suspended) && (type == null || c.CompanyType == type));
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(c => c.Name.Contains(term));
        }

        return await query
            .Select(c => new ListedCompany(c.Id, new CompanyBillingProfile(
                c.CompanyType, c.CountryCode, c.Name, c.ContactPersonName, c.OfficialEmail, c.PhoneNumber, c.Address, c.VerifiedAtUtc)))
            .ToListAsync(cancellationToken);
    }
}

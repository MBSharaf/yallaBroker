using Microsoft.EntityFrameworkCore;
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
                c.CompanyType, c.CountryCode, c.Name, c.ContactPersonName, c.OfficialEmail, c.PhoneNumber, c.Address))
            .FirstOrDefaultAsync(cancellationToken);
    }
}

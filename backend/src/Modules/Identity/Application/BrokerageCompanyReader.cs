using Microsoft.EntityFrameworkCore;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Identity.Application;

/// <summary>Read-only verified brokerage identity facts owned by Identity.</summary>
public sealed class BrokerageCompanyReader(
    IdentityDbContext db,
    TenantContext tenantContext) : IBrokerageCompanyReader
{
    public async Task<BrokerageIdentitySnapshot?> GetBrokerageIdentityAsync(Guid companyId, CancellationToken ct = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        return await db.Companies.AsNoTracking().IgnoreQueryFilters()
            .Where(c => !c.IsDeleted && c.Id == companyId && c.CompanyType == CompanyType.Brokerage)
            .Select(c => new BrokerageIdentitySnapshot(
                c.Id,
                c.Name,
                c.LegalName,
                c.CountryCode,
                c.GoeicRegistryNo,
                c.OfficialEmail,
                c.PhoneNumber,
                c.Address,
                c.IsPlatformVip,
                c.VerifiedAtUtc))
            .FirstOrDefaultAsync(ct);
    }
}

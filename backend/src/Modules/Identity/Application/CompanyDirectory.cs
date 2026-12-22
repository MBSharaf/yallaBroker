using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Identity.Application;

public sealed class CompanyDirectory(IdentityDbContext db, TenantContext tenantContext) : ICompanyDirectory
{
    public async Task<string?> GetNameAsync(Guid companyId, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        return await db.Companies.AsNoTracking()
            .Where(c => c.Id == companyId && c.Status == CompanyStatus.Approved)
            .Select(c => c.Name)
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<IReadOnlyDictionary<Guid, string>> GetNamesAsync(IReadOnlyCollection<Guid> companyIds, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        return await db.Companies.AsNoTracking()
            .Where(c => companyIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.Name, cancellationToken);
    }

    public async Task<string?> GetCountryCodeAsync(Guid companyId, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        return await db.Companies.AsNoTracking()
            .Where(c => c.Id == companyId && c.Status == CompanyStatus.Approved)
            .Select(c => c.CountryCode)
            .FirstOrDefaultAsync(cancellationToken);
    }

    public Task<IReadOnlyList<CompanyListing>> GetBrokeragesAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken = default)
        => BrokeragesAsync(c => ids.Contains(c.Id), ids.Count, cancellationToken);

    public Task<IReadOnlyList<CompanyListing>> SearchBrokeragesAsync(string namePart, int take, CancellationToken cancellationToken = default)
        => BrokeragesAsync(c => c.Name.Contains(namePart), take, cancellationToken);

    public async Task<IReadOnlyList<ApprovedDeveloperSummary>> ListApprovedDevelopersAsync(
        string? search,
        CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var query = db.Companies.AsNoTracking()
            .Where(c => c.CompanyType == CompanyType.Developer && c.Status == CompanyStatus.Approved);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(c => c.Name.Contains(term));
        }

        return await query
            .OrderBy(c => c.Name)
            .Select(c => new ApprovedDeveloperSummary(c.Id, c.Name, c.CountryCode, c.VerifiedAtUtc))
            .ToListAsync(cancellationToken);
    }

    public async Task<ApprovedDeveloperSummary?> GetApprovedDeveloperAsync(
        Guid companyId,
        CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        return await db.Companies.AsNoTracking()
            .Where(c => c.Id == companyId && c.CompanyType == CompanyType.Developer && c.Status == CompanyStatus.Approved)
            .Select(c => new ApprovedDeveloperSummary(c.Id, c.Name, c.CountryCode, c.VerifiedAtUtc))
            .FirstOrDefaultAsync(cancellationToken);
    }

    private async Task<IReadOnlyList<CompanyListing>> BrokeragesAsync(
        Expression<Func<Company, bool>> filter, int take, CancellationToken cancellationToken)
    {
        // Other companies are hidden from this tenant, so read past the filter but return only public facts.
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        return await db.Companies.AsNoTracking()
            .Where(c => c.CompanyType == CompanyType.Brokerage && c.Status == CompanyStatus.Approved)
            .Where(filter)
            .OrderBy(c => c.Name)
            .Take(take)
            .Select(c => new CompanyListing(c.Id, c.Name, c.IsPlatformVip))
            .ToListAsync(cancellationToken);
    }
}

namespace Platform.Shared.Contracts;

public sealed record CompanyListing(Guid Id, string Name, bool IsPlatformVip);

public sealed record ApprovedDeveloperSummary(
    Guid Id,
    string Name,
    string CountryCode,
    DateTime? VerifiedAtUtc);

/// <summary>Public facts about approved companies, for modules that must not read Identity tables.</summary>
public interface ICompanyDirectory
{
    Task<string?> GetNameAsync(Guid companyId, CancellationToken cancellationToken = default);

    /// <summary>Names of any companies, approved or not, for the platform team's lists.</summary>
    Task<IReadOnlyDictionary<Guid, string>> GetNamesAsync(IReadOnlyCollection<Guid> companyIds, CancellationToken cancellationToken = default);

    Task<string?> GetCountryCodeAsync(Guid companyId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<CompanyListing>> GetBrokeragesAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<CompanyListing>> SearchBrokeragesAsync(string namePart, int take, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<ApprovedDeveloperSummary>> ListApprovedDevelopersAsync(string? search, CancellationToken cancellationToken = default);

    Task<ApprovedDeveloperSummary?> GetApprovedDeveloperAsync(Guid companyId, CancellationToken cancellationToken = default);
}

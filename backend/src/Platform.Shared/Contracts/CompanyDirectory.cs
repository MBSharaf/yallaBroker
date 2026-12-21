namespace Platform.Shared.Contracts;

public sealed record CompanyListing(Guid Id, string Name, bool IsPlatformVip);

/// <summary>Public facts about approved companies, for modules that must not read Identity tables.</summary>
public interface ICompanyDirectory
{
    Task<string?> GetNameAsync(Guid companyId, CancellationToken cancellationToken = default);

    Task<string?> GetCountryCodeAsync(Guid companyId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<CompanyListing>> GetBrokeragesAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<CompanyListing>> SearchBrokeragesAsync(string namePart, int take, CancellationToken cancellationToken = default);
}

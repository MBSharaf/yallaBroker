namespace Platform.Shared.Pricing;

public interface IGeoIpResolver
{
    Task<string?> ResolveCountryCodeAsync(string ipAddress, CancellationToken cancellationToken = default);
}

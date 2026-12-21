namespace Platform.Shared.Contracts;

public sealed record SystemInfoDto(
    string Service,
    string ApiVersion,
    string Environment,
    DateTime UtcNow,
    string CorrelationId,
    int PlatformSettingsLoaded);

public interface ISystemInfoService
{
    Task<SystemInfoDto> GetSystemInfoAsync(CancellationToken cancellationToken = default);
}

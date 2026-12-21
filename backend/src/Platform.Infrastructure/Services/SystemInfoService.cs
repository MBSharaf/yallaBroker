using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Platform.Infrastructure.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Infrastructure.Services;

public sealed class SystemInfoService(
    PlatformDbContext dbContext,
    ITenantContext tenantContext,
    IDateTimeProvider clock,
    IHostEnvironment environment) : ISystemInfoService
{
    private const string ServiceName = "RealEstateB2B.Platform.Api";
    private const string ApiVersion = "v1";

    public async Task<SystemInfoDto> GetSystemInfoAsync(CancellationToken cancellationToken = default)
    {
        var settingsCount = await dbContext.PlatformSettings
            .AsNoTracking()
            .CountAsync(cancellationToken);

        return new SystemInfoDto(
            ServiceName,
            ApiVersion,
            environment.EnvironmentName,
            clock.UtcNow,
            tenantContext.CorrelationId,
            settingsCount);
    }
}

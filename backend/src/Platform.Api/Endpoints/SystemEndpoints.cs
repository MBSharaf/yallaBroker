using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Shared.Abstractions;

namespace Platform.Api.Endpoints;

public static class SystemEndpoints
{
    public static RouteGroupBuilder MapSystemEndpoints(this RouteGroupBuilder v1Group)
    {
        var group = v1Group.MapGroup("/system").WithTags("System");

        group.MapGet("/info", async (
            PlatformDbContext dbContext,
            ITenantContext tenantContext,
            IDateTimeProvider clock,
            IHostEnvironment env,
            CancellationToken ct) =>
        {
            var settingsCount = await dbContext.PlatformSettings.AsNoTracking().CountAsync(ct);

            return Results.Ok(new
            {
                service = "RealEstateB2B.Platform.Api",
                apiVersion = "v1",
                environment = env.EnvironmentName,
                utcNow = clock.UtcNow,
                correlationId = tenantContext.CorrelationId,
                platformSettingsLoaded = settingsCount
            });
        })
        .WithName("GetSystemInfo");

        return v1Group;
    }
}

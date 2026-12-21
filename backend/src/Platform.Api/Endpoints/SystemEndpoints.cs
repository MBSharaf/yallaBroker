using Platform.Shared.Contracts;

namespace Platform.Api.Endpoints;

public static class SystemEndpoints
{
    public static RouteGroupBuilder MapSystemEndpoints(this RouteGroupBuilder v1Group)
    {
        var group = v1Group.MapGroup("/system").WithTags("System");

        group.MapGet("/info", async (ISystemInfoService systemInfoService, CancellationToken ct)
            => Results.Ok(await systemInfoService.GetSystemInfoAsync(ct)))
            .WithName("GetSystemInfo");

        return v1Group;
    }
}

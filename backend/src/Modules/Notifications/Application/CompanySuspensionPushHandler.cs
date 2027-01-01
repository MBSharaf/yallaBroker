using System.Text.Json;
using Platform.Modules.Notifications.Push;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

/// <summary>Suspending a company ends the sessions of all its people. Their phones must stop showing its messages too.</summary>
public sealed class CompanySuspensionPushHandler(IPushTokenCleaner tokens) : IOutboxEventHandler
{
    /// <summary>CompanyStatus.Suspended of the Identity module.</summary>
    private const byte Suspended = 5;

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public string EventType => "identity.company.status_changed";

    private sealed record CompanyStatusPayload(Guid CompanyId, byte NewStatus);

    public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        if (JsonSerializer.Deserialize<CompanyStatusPayload>(payloadJson, JsonOptions) is { NewStatus: Suspended } payload)
        {
            await tokens.RemoveCompanyAsync(payload.CompanyId, cancellationToken);
        }
    }
}

using Microsoft.Extensions.Logging;
using Platform.Modules.Knowledge.Domain;
using Platform.Modules.Knowledge.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Knowledge.Application;

/// <summary>
/// Records real WhatsApp Broadcaster generation &amp; public teaser link click events
/// into [knw].[WhatsAppLinkEvents] for live Developer Effectiveness Reports (FR-28).
/// </summary>
public sealed class WhatsAppAnalyticsRecorder(
    KnowledgeDbContext db,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock,
    ILogger<WhatsAppAnalyticsRecorder> logger) : IWhatsAppAnalyticsRecorder
{
    public Task RecordBroadcastGeneratedAsync(
        Guid developerTenantId,
        Guid projectId,
        string projectName,
        string languageCode,
        CancellationToken ct = default)
        => RecordSafeAsync(developerTenantId, projectId, projectName, WhatsAppLinkEventKind.BroadcastGenerated, languageCode, ct);

    public Task RecordTeaserLinkOpenedAsync(
        Guid developerTenantId,
        Guid projectId,
        string projectName,
        CancellationToken ct = default)
        => RecordSafeAsync(developerTenantId, projectId, projectName, WhatsAppLinkEventKind.TeaserLinkOpened, "any", ct);

    private async Task RecordSafeAsync(
        Guid developerTenantId,
        Guid projectId,
        string projectName,
        WhatsAppLinkEventKind kind,
        string languageCode,
        CancellationToken ct)
    {
        try
        {
            using (mutableTenantContext.BeginTemporarySystemBypass())
            {
                db.WhatsAppLinkEvents.Add(WhatsAppLinkEvent.Create(
                    developerTenantId,
                    projectId,
                    projectName,
                    kind,
                    languageCode,
                    clock.UtcNow));
                await db.SaveChangesAsync(ct);
            }
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Could not persist WhatsApp analytics event {EventKind} for project {ProjectId}", kind, projectId);
        }
    }
}

using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Modules.Catalog.Application.Drawings;

/// <summary>Takes the answer of the AI team for one page. Whoever sends it is known only by the signature.</summary>
public sealed class DrawingInbox(CatalogDbContext db, TenantContext tenant, IDateTimeProvider clock, DrawingSettings settings)
{
    public const int MaxBodyBytes = 256 * 1024;

    public async Task<Result<DrawingAccepted>> TakeAsync(string? key, string? timestamp, string? signature, string body, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(settings.Secret) || key?.Trim() != DrawingSender.AgentKey
            || !WebhookSigning.IsValid(settings.Secret, timestamp, signature, body, clock.UtcNow))
        {
            return CatalogErrors.DrawingSignature;
        }

        DrawingResult? result;
        try
        {
            result = JsonSerializer.Deserialize<DrawingResult>(body, JsonSerializerOptions.Web);
        }
        catch (JsonException ex)
        {
            return CatalogErrors.DrawingShape($"The JSON cannot be read at {ex.Path ?? "$"}.");
        }

        if (result is null)
        {
            return CatalogErrors.DrawingShape("The body is empty.");
        }

        if (DrawingCheck.ShapeError(result) is { } wrong)
        {
            return CatalogErrors.DrawingShape(wrong);
        }

        using var bypass = tenant.BeginTemporarySystemBypass();
        var page = await db.DrawingPages.FirstOrDefaultAsync(p => p.Id == result.PageId && p.JobId == result.JobId && p.Status != DrawingPageStatus.Uploading, ct);
        if (page is null)
        {
            return CatalogErrors.DrawingsNotFound;
        }

        if (result.Status == "failed")
        {
            page.Fail(Text.OrNull(result.Error) ?? "NOT_READ");
            await db.SaveChangesAsync(ct);
            return new DrawingAccepted(true, []);
        }

        var codes = await db.Units.AsNoTracking().Where(u => u.ProjectId == page.ProjectId && u.ModelCode != null).Select(u => u.ModelCode).Distinct().ToListAsync(ct);
        var known = codes.Select(MatchKey.Of).ToHashSet();
        var outcomes = new List<DrawingItemOutcome>();
        var stored = new List<CheckedDrawing>();
        foreach (var item in result.Items!)
        {
            var problems = item.Kind == DrawingItem.UnitPlan ? DrawingCheck.Problems(item, page.WidthPx, page.HeightPx) : [];
            var isInteractive = item.Kind == DrawingItem.UnitPlan && problems.Count == 0;
            if (MatchKey.Of(item.ModelCode) is { Length: > 0 } model && !known.Contains(model))
            {
                // Only a note: the drawing is fine, and it may still fit a model by its rooms and area.
                problems.Add($"MODEL_NOT_IN_SHEET: {item.ModelCode}");
            }

            // With a wrong frame the reader gets the whole page, not a cut of another flat.
            stored.Add(new CheckedDrawing(problems.Contains(DrawingCheck.BoxMismatch) ? item with { Box = [0, 0, 1000, 1000] } : item, isInteractive));
            outcomes.Add(new DrawingItemOutcome(outcomes.Count, item.Kind, isInteractive, problems));
        }

        page.MarkRead(DrawingBook.ToJson(stored), clock.UtcNow);
        db.AddAuditEntry(clock, new AuditEntry("PROJECT_DRAWING_READ", nameof(DrawingPage), page.Id.ToString(),
            OverrideTenantId: page.TenantId, OverrideActorType: ActorType.AiAgent,
            NewValuesJson: AuditJson.Serialize(new { page.FileName, page.PageNumber, Items = outcomes })));
        await db.SaveChangesAsync(ct);
        return new DrawingAccepted(true, outcomes);
    }
}

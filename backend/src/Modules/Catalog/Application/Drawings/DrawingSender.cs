using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Platform.Infrastructure.Email;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Security;

namespace Platform.Modules.Catalog.Application.Drawings;

/// <summary>The link of the AI team and the secret shared with them. Without both, pages wait and their originals are shown.</summary>
public sealed class DrawingSettings(IConfiguration configuration)
{
    public string? WebhookUrl => configuration["AI_DRAWINGS_WEBHOOK_URL"]?.Trim();
    public string? Secret => configuration["AI_DRAWINGS_HMAC_SECRET"]?.Trim();

    public bool IsConnected => !string.IsNullOrEmpty(Secret)
        && Uri.TryCreate(WebhookUrl, UriKind.Absolute, out var uri)
        && (uri.Scheme == Uri.UriSchemeHttps || (uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback));
}

/// <summary>Sends waiting pages to the AI team, one request for each page, and asks again when no answer comes.</summary>
public sealed class DrawingSender(
    CatalogDbContext db,
    TenantContext tenant,
    IDateTimeProvider clock,
    IObjectStorage storage,
    WebAppLinks links,
    DrawingSettings settings,
    IHttpClientFactory http,
    ILogger<DrawingSender> logger)
{
    public const string HttpClientName = "AiDrawings";
    public const string AgentKey = "drawings";
    public const string ResultPath = "api/v1/webhooks/ai/drawings";
    public const int MaxAttempts = 3;
    private const int MaxOpenPerProject = 10;
    private const int MaxProjects = 50;
    private static readonly TimeSpan AnswerTime = TimeSpan.FromMinutes(10);
    private static readonly TimeSpan PauseAfterFailure = TimeSpan.FromMinutes(2);

    public async Task CleanUpAsync(CancellationToken ct = default)
    {
        using var bypass = tenant.BeginTemporarySystemBypass();
        await DrawingService.CleanUpAsync(db, storage, clock.UtcNow, ct);
    }

    /// <returns>How many pages were taken by the other side.</returns>
    public async Task<int> SendDueAsync(CancellationToken ct = default)
    {
        if (!settings.IsConnected)
        {
            return 0;
        }

        using var bypass = tenant.BeginTemporarySystemBypass();
        var now = clock.UtcNow;
        var (late, paused) = (now - AnswerTime, now - PauseAfterFailure);

        // After a refusal everybody waits: when the other side is down, asking for the next page would fail too.
        if (await db.DrawingPages.AnyAsync(p => p.Status == DrawingPageStatus.Waiting && p.SentAtUtc > paused, ct))
        {
            return 0;
        }

        // A page waits for the price sheet, because the reader is told the model codes. Projects take turns, so a large one does not hold the others.
        var projects = await db.DrawingPages
            .Where(p => (p.Status == DrawingPageStatus.Waiting || (p.Status == DrawingPageStatus.Sent && p.SentAtUtc <= late))
                && db.Projects.Any(project => project.Id == p.ProjectId) && db.Units.Any(u => u.ProjectId == p.ProjectId))
            .GroupBy(p => p.ProjectId).OrderBy(g => g.Min(p => p.SentAtUtc ?? p.CreatedAtUtc)).Select(g => g.Key).Take(MaxProjects).ToListAsync(ct);

        var sent = 0;
        foreach (var projectId in projects)
        {
            await db.DrawingPages.Where(p => p.ProjectId == projectId && p.Status == DrawingPageStatus.Sent && p.SentAtUtc <= late && p.Attempts >= MaxAttempts)
                .ExecuteUpdateAsync(set => set.SetProperty(p => p.Status, DrawingPageStatus.Failed).SetProperty(p => p.Error, "NO_ANSWER"), ct);
            var open = await db.DrawingPages.CountAsync(p => p.ProjectId == projectId && p.Status == DrawingPageStatus.Sent && p.SentAtUtc > late, ct);
            var toSend = await db.DrawingPages.AsNoTracking()
                .Where(p => p.ProjectId == projectId && (p.Status == DrawingPageStatus.Waiting || (p.Status == DrawingPageStatus.Sent && p.SentAtUtc <= late)))
                .OrderBy(p => p.CreatedAtUtc).ThenBy(p => p.PageNumber).Take(Math.Max(0, MaxOpenPerProject - open)).ToListAsync(ct);
            if (toSend.Count == 0)
            {
                continue;
            }

            var about = await AboutAsync(projectId, ct);
            foreach (var page in toSend)
            {
                // Another server may have taken the page a moment ago; only one of them moves it.
                if (!await MoveAsync(page, ct))
                {
                    continue;
                }

                if (!await SendAsync(page, about, ct))
                {
                    return sent;
                }

                sent++;
            }
        }

        return sent;
    }

    private async Task<bool> MoveAsync(DrawingPage page, CancellationToken ct)
    {
        var now = clock.UtcNow;
        return await db.DrawingPages.Where(p => p.Id == page.Id && p.Status == page.Status && p.Attempts == page.Attempts && p.SentAtUtc == page.SentAtUtc)
            .ExecuteUpdateAsync(set => set.SetProperty(p => p.Status, DrawingPageStatus.Sent).SetProperty(p => p.Attempts, page.Attempts + 1)
                .SetProperty(p => p.SentAtUtc, now).SetProperty(p => p.Error, (string?)null), ct) == 1;
    }

    /// <summary>What the reader is told about the project. Prices and clients stay here.</summary>
    private async Task<object> AboutAsync(Guid projectId, CancellationToken ct)
    {
        var name = await db.Projects.AsNoTracking().Where(p => p.Id == projectId).Select(p => p.Name).FirstAsync(ct);
        var units = await DrawingService.UnitsOf(db.Units.AsNoTracking(), projectId).ToListAsync(ct);
        return new
        {
            name,
            buildings = units.Where(u => MatchKey.Of(u.Building).Length > 0).DistinctBy(u => MatchKey.Of(u.Building)).Select(u => u.Building),
            models = units.Where(u => MatchKey.Of(u.ModelCode).Length > 0).GroupBy(u => MatchKey.Of(u.ModelCode)).Select(g => new
            {
                code = g.First().ModelCode,
                units = g.Count(),
                bedrooms = g.Where(u => u.Bedrooms is not null).Select(u => u.Bedrooms).Distinct().Order(),
                bathrooms = g.Where(u => u.Bathrooms is not null).Select(u => u.Bathrooms).Distinct().Order(),
                areaSqm = new[] { g.Min(u => u.AreaSqm), g.Max(u => u.AreaSqm) }
            })
        };
    }

    private async Task<bool> SendAsync(DrawingPage page, object project, CancellationToken ct)
    {
        var now = clock.UtcNow;
        var image = storage.CreateObjectDownloadUrl(page.StorageKey, now);
        var body = JsonSerializer.Serialize(new
        {
            eventType = "drawings.page.read",
            eventId = Guid.CreateVersion7(),
            jobId = page.JobId,
            pageId = page.Id,
            attempt = page.Attempts + 1,
            sentAtUtc = now,
            image = new { url = Absolute(image.Url), expiresAtUtc = image.ExpiresAtUtc, mimeType = "image/jpeg", widthPx = page.WidthPx, heightPx = page.HeightPx },
            page = new { fileName = page.FileName, number = page.PageNumber, count = page.PageCount, text = page.PageText ?? string.Empty },
            project,
            resultUrl = links.To(ResultPath)
        }, JsonSerializerOptions.Web);

        string problem;
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, settings.WebhookUrl) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
            var seconds = WebhookSigning.Seconds(now);
            request.Headers.Add(WebhookSigning.KeyHeader, AgentKey);
            request.Headers.Add(WebhookSigning.TimestampHeader, seconds.ToString(System.Globalization.CultureInfo.InvariantCulture));
            request.Headers.Add(WebhookSigning.SignatureHeader, WebhookSigning.Sign(settings.Secret!, seconds, body));
            request.Headers.Add(WebhookSigning.IdempotencyHeader, $"{page.Id:N}-{page.Attempts + 1}");
            using var response = await http.CreateClient(HttpClientName).SendAsync(request, ct);
            if (response.IsSuccessStatusCode)
            {
                return true;
            }

            problem = $"HTTP_{(int)response.StatusCode}";
        }
        catch (Exception ex) when (ex is HttpRequestException || (ex is TaskCanceledException && !ct.IsCancellationRequested))
        {
            problem = "NOT_REACHED";
        }

        logger.LogWarning("Page {PageId} was not taken by the drawings reader: {Problem}", page.Id, problem);
        // It never arrived, so it does not count as an attempt: an outage of an hour must not fail a whole PDF.
        await db.DrawingPages.Where(p => p.Id == page.Id && p.Status == DrawingPageStatus.Sent && p.Attempts == page.Attempts + 1)
            .ExecuteUpdateAsync(set => set.SetProperty(p => p.Status, DrawingPageStatus.Waiting).SetProperty(p => p.Attempts, page.Attempts).SetProperty(p => p.Error, problem), ct);
        return false;
    }

    /// <summary>Files on the server's own disk have an address without a host.</summary>
    private string Absolute(string url) => url.StartsWith('/') ? links.To(url.TrimStart('/')) : url;
}

public sealed class DrawingWorker(IServiceScopeFactory scopes, ILogger<DrawingWorker> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromSeconds(20);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var sender = scope.ServiceProvider.GetRequiredService<DrawingSender>();
                await sender.CleanUpAsync(stoppingToken);
                await sender.SendDueAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // The database may be restarting. The next tick tries again.
                logger.LogError(ex, "Sending drawings failed");
            }
        }
    }
}

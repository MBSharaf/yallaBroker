using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Chat.Application;

public interface IOutboundWebhookDispatcher
{
    Task<Guid?> DispatchEventAsync(
        Guid developerTenantId,
        string eventType,
        Guid? conversationId,
        string idempotencyKey,
        object payload,
        CancellationToken ct = default);

    Task DeliverByIdAsync(Guid deliveryId, CancellationToken ct = default);
    Task<int> ProcessDueRetriesAsync(CancellationToken ct = default);
}

/// <summary>
/// Reliable outbound AI webhook dispatcher (DOC-10 Section 3 &amp; 7):
/// - Signs every request with HMAC-SHA256 + Unix timestamp + EventId + IdempotencyKey + CorrelationId
/// - Routes to built-in MockAiSandboxService when UseBuiltInSandbox is enabled, or via IHttpClientFactory to the external AI endpoint
/// - Implements exponential backoff retries (5s -> 30s -> 2m -> 10m -> 30m) and Dead Letter Queue (DLQ)
/// </summary>
public sealed class OutboundWebhookDispatcher(
    ChatDbContext db,
    IHttpClientFactory httpClientFactory,
    IWebhookSignatureService signatureService,
    ISecretProtector secretProtector,
    IMockAiSandboxService sandbox,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock,
    ILogger<OutboundWebhookDispatcher> logger) : IOutboundWebhookDispatcher
{
    public const string HttpClientName = "ChatAiWebhook";
    private const int BatchSize = 20;
    private const int ReplyCharsKept = 500;
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<Guid?> DispatchEventAsync(
        Guid developerTenantId,
        string eventType,
        Guid? conversationId,
        string idempotencyKey,
        object payload,
        CancellationToken ct = default)
    {
        AiAgentConfiguration? config;
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            config = await db.AiAgentConfigurations.AsNoTracking().IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.TenantId == developerTenantId && !c.IsDeleted, ct);
        }

        if (config is null || !config.IsEnabled)
        {
            return null;
        }

        var targetUrl = config.UseBuiltInSandbox
            ? $"sandbox://developer/{developerTenantId:N}/agent"
            : config.OutboundWebhookUrl;

        if (string.IsNullOrWhiteSpace(targetUrl))
        {
            return null;
        }

        var now = clock.UtcNow;
        var eventId = Guid.CreateVersion7();
        var correlationId = mutableTenantContext.CorrelationId;
        var payloadJson = JsonSerializer.Serialize(payload, JsonOptions);

        var delivery = WebhookDelivery.CreatePending(
            developerTenantId,
            eventId,
            eventType,
            conversationId,
            correlationId,
            idempotencyKey,
            targetUrl,
            payloadJson,
            config.MaxRetryAttempts,
            now);

        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            db.WebhookDeliveries.Add(delivery);
            await db.SaveChangesAsync(ct);
        }

        await DeliverByIdAsync(delivery.Id, ct);
        return delivery.Id;
    }

    public async Task DeliverByIdAsync(Guid deliveryId, CancellationToken ct = default)
    {
        WebhookDelivery? delivery;
        AiAgentConfiguration? config;

        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            delivery = await db.WebhookDeliveries.IgnoreQueryFilters()
                .FirstOrDefaultAsync(d => d.Id == deliveryId && !d.IsDeleted, ct);
            if (delivery is null || delivery.Status is WebhookDeliveryStatus.Succeeded or WebhookDeliveryStatus.FailedPermanent)
            {
                return;
            }

            config = await db.AiAgentConfigurations.AsNoTracking().IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.TenantId == delivery.TenantId && !c.IsDeleted, ct);
        }

        if (config is null)
        {
            await RecordFailureAsync(delivery.Id, null, 0, "AI agent configuration not found.", isRetryable: false, ct);
            return;
        }

        var rawSecret = secretProtector.Unprotect(config.WebhookHmacSecretProtected);
        var ts = new DateTimeOffset(DateTime.SpecifyKind(clock.UtcNow, DateTimeKind.Utc)).ToUnixTimeSeconds();
        var tsHeader = ts.ToString(CultureInfo.InvariantCulture);
        var signature = signatureService.ComputeSignature(rawSecret, ts, delivery.PayloadJson);

        var sw = Stopwatch.StartNew();

        // Built-in Mock AI Sandbox path (still executes full HMAC signature verification + Live Inventory Gateway + Signed Inbound Webhook!)
        if (delivery.TargetUrl.StartsWith("sandbox://", StringComparison.OrdinalIgnoreCase))
        {
            try
            {
                var (statusCode, summary) = await sandbox.HandleSignedOutboundEventAsync(
                    config, rawSecret, delivery.EventType, tsHeader, signature, delivery.PayloadJson, ct);
                sw.Stop();

                if (statusCode is >= 200 and < 300)
                {
                    await RecordSuccessAsync(delivery.Id, statusCode, (int)sw.ElapsedMilliseconds, ct);
                }
                else
                {
                    await RecordFailureAsync(delivery.Id, statusCode, (int)sw.ElapsedMilliseconds, summary, IsRetryableStatus(statusCode), ct);
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                sw.Stop();
                logger.LogWarning(ex, "Sandbox webhook delivery {DeliveryId} failed", delivery.Id);
                await RecordFailureAsync(delivery.Id, null, (int)sw.ElapsedMilliseconds, ex.Message, isRetryable: true, ct);
            }

            return;
        }

        // Real external HTTP webhook delivery via IHttpClientFactory
        try
        {
            var client = httpClientFactory.CreateClient(HttpClientName);
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(config.TimeoutSeconds));

            using var req = new HttpRequestMessage(HttpMethod.Post, delivery.TargetUrl);
            req.Content = new StringContent(delivery.PayloadJson, Encoding.UTF8, "application/json");
            req.Headers.Add(ChatWebhookHeaders.AgentKey, config.AgentKeyId);
            req.Headers.Add(ChatWebhookHeaders.Timestamp, tsHeader);
            req.Headers.Add(ChatWebhookHeaders.Signature, signature);
            req.Headers.Add(ChatWebhookHeaders.EventId, delivery.EventId.ToString("D"));
            req.Headers.Add(ChatWebhookHeaders.IdempotencyKey, delivery.IdempotencyKey);
            req.Headers.Add(ChatWebhookHeaders.CorrelationId, delivery.CorrelationId);

            using var response = await client.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, timeoutCts.Token);
            sw.Stop();

            var statusCode = (int)response.StatusCode;
            if (response.IsSuccessStatusCode)
            {
                await RecordSuccessAsync(delivery.Id, statusCode, (int)sw.ElapsedMilliseconds, ct);
                return;
            }

            var retryable = IsRetryableStatus(statusCode);
            var errMsg = $"Remote webhook returned HTTP {statusCode} ({response.ReasonPhrase}). {await ReadReplyStartAsync(response, timeoutCts.Token)}";
            await RecordFailureAsync(delivery.Id, statusCode, (int)sw.ElapsedMilliseconds, errMsg, retryable, ct);
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            sw.Stop();
            await RecordFailureAsync(delivery.Id, (int)HttpStatusCode.RequestTimeout, (int)sw.ElapsedMilliseconds, "Outbound webhook timed out.", isRetryable: true, ct);
        }
        catch (HttpRequestException ex)
        {
            sw.Stop();
            await RecordFailureAsync(delivery.Id, null, (int)sw.ElapsedMilliseconds, ex.Message, isRetryable: true, ct);
        }
    }

    public async Task<int> ProcessDueRetriesAsync(CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        List<Guid> dueIds;
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            dueIds = await db.WebhookDeliveries.AsNoTracking().IgnoreQueryFilters()
                .Where(d => !d.IsDeleted
                    && (d.Status == WebhookDeliveryStatus.Pending || d.Status == WebhookDeliveryStatus.Retrying)
                    && d.NextRetryAtUtc != null
                    && d.NextRetryAtUtc <= now)
                .OrderBy(d => d.NextRetryAtUtc)
                .Take(BatchSize)
                .Select(d => d.Id)
                .ToListAsync(ct);
        }

        foreach (var id in dueIds)
        {
            await DeliverByIdAsync(id, ct);
        }

        return dueIds.Count;
    }

    private async Task RecordSuccessAsync(Guid deliveryId, int statusCode, int latencyMs, CancellationToken ct)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var delivery = await db.WebhookDeliveries.IgnoreQueryFilters()
                .FirstOrDefaultAsync(d => d.Id == deliveryId, ct);
            if (delivery is null) return;
            delivery.MarkSucceeded(statusCode, latencyMs, clock.UtcNow);
            await db.SaveChangesAsync(ct);
        }
    }

    private async Task RecordFailureAsync(Guid deliveryId, int? statusCode, int latencyMs, string error, bool isRetryable, CancellationToken ct)
    {
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            var delivery = await db.WebhookDeliveries.IgnoreQueryFilters()
                .FirstOrDefaultAsync(d => d.Id == deliveryId, ct);
            if (delivery is null) return;
            delivery.MarkFailure(statusCode, latencyMs, error, isRetryable, clock.UtcNow);
            await db.SaveChangesAsync(ct);
        }
    }

    /// <summary>The first part of the refusal, so the developer's team can see why. Only that much is read.</summary>
    private static async Task<string> ReadReplyStartAsync(HttpResponseMessage response, CancellationToken ct)
    {
        using var reader = new StreamReader(await response.Content.ReadAsStreamAsync(ct));
        var buffer = new char[ReplyCharsKept];
        var length = await reader.ReadBlockAsync(buffer, ct);
        return new string(buffer, 0, length);
    }

    private static bool IsRetryableStatus(int statusCode)
        => statusCode == 408 || statusCode == 429 || statusCode >= 500;
}

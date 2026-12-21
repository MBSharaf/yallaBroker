using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Platform.Modules.Notifications.Domain;

namespace Platform.Modules.Notifications.Push;

public sealed class PushNotificationOptions
{
    public const string SectionName = "Push";
    public bool ExpoEnabled { get; set; }
    public string ExpoEndpoint { get; set; } = "https://exp.host/--/api/v2/push/send";
    public string? ExpoAccessToken { get; set; }
}

public sealed record PushPayload(
    string Token,
    PushPlatform Platform,
    string Title,
    string Body,
    string DeepLink,
    NotificationType Type,
    NotificationPriority Priority,
    Guid NotificationId);

public sealed record PushDispatchSummary(
    int AttemptedCount,
    int DeliveredCount,
    IReadOnlyList<string> InvalidTokens);

public interface IPushNotificationSender
{
    Task<PushDispatchSummary> SendBatchAsync(IReadOnlyList<PushPayload> messages, CancellationToken ct = default);
}

/// <summary>
/// Production Expo Push API dispatcher (FCM & APNs unified gateway) using IHttpClientFactory.
/// In Development/CI when Push:ExpoEnabled is false, logs structured diagnostics without making outbound network calls.
/// </summary>
public sealed class ExpoPushNotificationSender(
    IHttpClientFactory httpClientFactory,
    IOptions<PushNotificationOptions> options,
    ILogger<ExpoPushNotificationSender> logger) : IPushNotificationSender
{
    public const string HttpClientName = "ExpoPush";
    private const int MaxBatchSize = 100;

    public async Task<PushDispatchSummary> SendBatchAsync(IReadOnlyList<PushPayload> messages, CancellationToken ct = default)
    {
        if (messages.Count == 0)
        {
            return new PushDispatchSummary(0, 0, []);
        }

        var cfg = options.Value;
        if (!cfg.ExpoEnabled)
        {
            logger.LogInformation(
                "Push delivery simulated (Push:ExpoEnabled=false) for {Count} device(s), first type {Type}",
                messages.Count, messages[0].Type);
            return new PushDispatchSummary(messages.Count, messages.Count, []);
        }

        var delivered = 0;
        var invalidTokens = new List<string>();
        var client = httpClientFactory.CreateClient(HttpClientName);

        foreach (var chunk in messages.Chunk(MaxBatchSize))
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, cfg.ExpoEndpoint);
            if (!string.IsNullOrWhiteSpace(cfg.ExpoAccessToken))
            {
                request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", cfg.ExpoAccessToken);
            }

            var wirePayload = chunk.Select(m => new
            {
                to = m.Token,
                title = m.Title,
                body = m.Body,
                sound = "default",
                priority = m.Priority == NotificationPriority.High ? "high" : "default",
                data = new
                {
                    notificationId = m.NotificationId,
                    type = (byte)m.Type,
                    deepLink = m.DeepLink
                }
            }).ToArray();

            request.Content = JsonContent.Create(wirePayload);

            try
            {
                using var response = await client.SendAsync(request, ct);
                if (!response.IsSuccessStatusCode)
                {
                    logger.LogWarning("Expo Push API returned HTTP {StatusCode} for chunk of {Count} messages",
                        (int)response.StatusCode, chunk.Length);
                    continue;
                }

                await using var stream = await response.Content.ReadAsStreamAsync(ct);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
                if (doc.RootElement.TryGetProperty("data", out var tickets) && tickets.ValueKind == JsonValueKind.Array)
                {
                    var index = 0;
                    foreach (var ticket in tickets.EnumerateArray())
                    {
                        var status = ticket.TryGetProperty("status", out var s) ? s.GetString() : null;
                        if (string.Equals(status, "ok", StringComparison.OrdinalIgnoreCase))
                        {
                            delivered++;
                        }
                        else if (ticket.TryGetProperty("details", out var details)
                            && details.TryGetProperty("error", out var err)
                            && string.Equals(err.GetString(), "DeviceNotRegistered", StringComparison.OrdinalIgnoreCase)
                            && index < chunk.Length)
                        {
                            invalidTokens.Add(chunk[index].Token);
                        }

                        index++;
                    }
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogWarning(ex, "Expo Push API call failed for chunk of {Count} messages", chunk.Length);
            }
        }

        return new PushDispatchSummary(messages.Count, delivered, invalidTokens);
    }
}

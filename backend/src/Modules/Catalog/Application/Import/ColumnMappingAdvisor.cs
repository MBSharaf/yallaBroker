using System.Net.Http.Json;
using System.Globalization;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Platform.Shared.Security;

namespace Platform.Modules.Catalog.Application.Import;

/// <summary>
/// Pluggable column mapping advisor. Uses the fast local Arabic/English dictionary by default,
/// and optionally calls the AI Parsing Webhook (DOC-10 Section 5) when AI_PARSING_WEBHOOK_URL is configured.
/// </summary>
/// <param name="Fields">Our field name to the title of its column.</param>
/// <param name="ByAi">Whether the AI recognized at least one of the columns.</param>
public sealed record ColumnMapping(Dictionary<string, string> Fields, bool ByAi = false);

public interface IColumnMappingAdvisor
{
    Task<ColumnMapping> SuggestMappingAsync(
        Guid tenantId,
        IReadOnlyList<string> headers,
        IReadOnlyList<IReadOnlyList<string>> sampleRows,
        CancellationToken ct = default);
}

public sealed class HybridColumnMappingAdvisor(
    IConfiguration configuration,
    ILogger<HybridColumnMappingAdvisor> logger,
    IHttpClientFactory httpClientFactory) : IColumnMappingAdvisor
{
    public async Task<ColumnMapping> SuggestMappingAsync(
        Guid tenantId,
        IReadOnlyList<string> headers,
        IReadOnlyList<IReadOnlyList<string>> sampleRows,
        CancellationToken ct = default)
    {
        var local = ColumnMatcher.Match(headers);
        var byAi = false;

        // The AI is asked as soon as the dictionary leaves a column unread. When it knows them all, there is nothing to ask.
        var webhookUrl = configuration["AI_PARSING_WEBHOOK_URL"];
        if (string.IsNullOrWhiteSpace(webhookUrl)
            || local.Count == SheetFields.All.Length || headers.All(header => local.ContainsValue(header)))
        {
            return new ColumnMapping(local);
        }

        try
        {
            using var client = httpClientFactory.CreateClient("AiParsing");
            var timeoutSeconds = configuration.GetValue("AI_PARSING_TIMEOUT_SECONDS", 15);
            client.Timeout = TimeSpan.FromSeconds(Math.Clamp(timeoutSeconds, 3, 45));

            // Only the shape of the samples leaves the platform: "6500000" goes out as "9999999". Formula prefixes are cut off.
            var sanitizedSamples = sampleRows
                .Take(3)
                .Select(row => row.Select(cell => new string(cell.TrimStart('=', '+', '-', '@').Select(c => char.IsDigit(c) ? '9' : c).ToArray())).ToArray())
                .ToArray();

            var payload = JsonSerializer.Serialize(new
            {
                tenantId,
                headers,
                sampleRows = sanitizedSamples,
                knownFields = SheetFields.All
            });

            using var request = new HttpRequestMessage(HttpMethod.Post, webhookUrl)
            {
                Content = new StringContent(payload, Encoding.UTF8, "application/json")
            };

            // The secret shared with the AI team. The platform's own master key must never be needed on the other side.
            var secret = configuration["AI_DRAWINGS_HMAC_SECRET"];
            if (!string.IsNullOrWhiteSpace(secret))
            {
                var seconds = WebhookSigning.Seconds(DateTime.UtcNow);
                request.Headers.Add(WebhookSigning.TimestampHeader, seconds.ToString(CultureInfo.InvariantCulture));
                request.Headers.Add(WebhookSigning.SignatureHeader, WebhookSigning.Sign(secret.Trim(), seconds, payload));
            }

            using var response = await client.SendAsync(request, ct);
            if (!response.IsSuccessStatusCode)
            {
                return new ColumnMapping(local);
            }

            var aiResponse = await response.Content.ReadFromJsonAsync<AiMappingResponse>(ct);
            if (aiResponse?.Mapping is null)
            {
                return new ColumnMapping(local);
            }

            var headerSet = new HashSet<string>(headers, StringComparer.Ordinal);
            foreach (var (field, header) in aiResponse.Mapping)
            {
                if (SheetFields.All.Contains(field) && !local.ContainsKey(field) && headerSet.Contains(header) && !local.ContainsValue(header))
                {
                    local[field] = header;
                    byAi = true;
                }
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "AI column mapping webhook unavailable; falling back to local dictionary");
        }

        return new ColumnMapping(local, byAi);
    }

    private sealed record AiMappingResponse(Dictionary<string, string>? Mapping);
}

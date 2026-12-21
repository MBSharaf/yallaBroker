using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Platform.Modules.Catalog.Application.Import;

/// <summary>
/// Pluggable column mapping advisor. Uses the fast local Arabic/English dictionary by default,
/// and optionally calls the AI Parsing Webhook (DOC-10 Section 5) when AI_PARSING_WEBHOOK_URL is configured.
/// </summary>
public interface IColumnMappingAdvisor
{
    Task<Dictionary<string, string>> SuggestMappingAsync(
        Guid tenantId,
        IReadOnlyList<string> headers,
        IReadOnlyList<IReadOnlyList<string>> sampleRows,
        CancellationToken ct = default);
}

public sealed class HybridColumnMappingAdvisor(
    IConfiguration configuration,
    ILogger<HybridColumnMappingAdvisor> logger,
    IHttpClientFactory? httpClientFactory = null) : IColumnMappingAdvisor
{
    public async Task<Dictionary<string, string>> SuggestMappingAsync(
        Guid tenantId,
        IReadOnlyList<string> headers,
        IReadOnlyList<IReadOnlyList<string>> sampleRows,
        CancellationToken ct = default)
    {
        var local = ColumnMatcher.Match(headers);

        // If the deterministic dictionary already matched both required core columns (code + price), skip external latency.
        var webhookUrl = configuration["AI_PARSING_WEBHOOK_URL"];
        if (string.IsNullOrWhiteSpace(webhookUrl)
            || (local.ContainsKey(SheetFields.Code) && local.ContainsKey(SheetFields.Price)))
        {
            return local;
        }

        try
        {
            using var client = httpClientFactory?.CreateClient("AiParsing") ?? new HttpClient();
            var timeoutSeconds = configuration.GetValue("AI_PARSING_TIMEOUT_SECONDS", 15);
            client.Timeout = TimeSpan.FromSeconds(Math.Clamp(timeoutSeconds, 3, 45));

            // Strip any spreadsheet formula prefixes before sending samples outside the platform.
            var sanitizedSamples = sampleRows
                .Take(3)
                .Select(row => row.Select(cell => cell.TrimStart('=', '+', '-', '@')).ToArray())
                .ToArray();

            var payload = JsonSerializer.Serialize(new
            {
                tenantId,
                headers,
                sampleRows = sanitizedSamples,
                knownFields = new[]
                {
                    SheetFields.Code, SheetFields.Price, SheetFields.Area, SheetFields.Status, SheetFields.Type,
                    SheetFields.DownPayment, SheetFields.Bedrooms, SheetFields.Bathrooms, SheetFields.Floor,
                    SheetFields.View, SheetFields.Finishing
                }
            });

            using var request = new HttpRequestMessage(HttpMethod.Post, webhookUrl)
            {
                Content = new StringContent(payload, Encoding.UTF8, "application/json")
            };

            var secret = configuration["AI_WEBHOOK_MASTER_ENCRYPTION_KEY"];
            if (!string.IsNullOrWhiteSpace(secret))
            {
                var sig = Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes(payload)));
                request.Headers.Add("X-Webhook-Signature", $"sha256={sig}");
            }

            using var response = await client.SendAsync(request, ct);
            if (!response.IsSuccessStatusCode)
            {
                return local;
            }

            var aiResponse = await response.Content.ReadFromJsonAsync<AiMappingResponse>(ct);
            if (aiResponse?.Mapping is null)
            {
                return local;
            }

            var headerSet = new HashSet<string>(headers, StringComparer.Ordinal);
            foreach (var (field, header) in aiResponse.Mapping)
            {
                if (!local.ContainsKey(field) && headerSet.Contains(header))
                {
                    local[field] = header;
                }
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "AI column mapping webhook unavailable; falling back to local dictionary");
        }

        return local;
    }

    private sealed record AiMappingResponse(Dictionary<string, string>? Mapping);
}

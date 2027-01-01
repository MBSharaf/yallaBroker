using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Platform.Modules.Notifications.Push;

public enum ExpoOutcome
{
    Answered,

    /// <summary>The network, a limit or Expo itself failed. The same request can work later.</summary>
    TryAgain,

    /// <summary>The request itself is wrong, so sending it again changes nothing.</summary>
    Refused
}

/// <param name="Data">The "data" of the answer. Only set when Expo answered.</param>
public sealed record ExpoReply(ExpoOutcome Outcome, JsonElement Data = default, TimeSpan? RetryAfter = null);

/// <summary>One call to the Expo Push API. It never throws for a failed call: it logs the reason and says what to do next.</summary>
public sealed class ExpoPushClient(
    IHttpClientFactory httpClientFactory,
    IOptions<PushNotificationOptions> options,
    ILogger<ExpoPushClient> logger)
{
    public const string HttpClientName = "ExpoPush";

    public async Task<ExpoReply> PostAsync<TBody>(string endpoint, TBody body, CancellationToken ct)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, endpoint) { Content = JsonContent.Create(body) };
            if (!string.IsNullOrWhiteSpace(options.Value.ExpoAccessToken))
            {
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.Value.ExpoAccessToken);
            }

            using var response = await httpClientFactory.CreateClient(HttpClientName).SendAsync(request, ct);
            return response.IsSuccessStatusCode
                ? await ReadAnswerAsync(response, ct)
                : await ReadFailureAsync(response, ct);
        }
        // A timeout is an OperationCanceledException too. Only a stop of the server may leave this method.
        catch (Exception ex) when (!ct.IsCancellationRequested && ex is HttpRequestException or OperationCanceledException or IOException)
        {
            logger.LogWarning(ex, "Expo did not answer");
            return new ExpoReply(ExpoOutcome.TryAgain);
        }
    }

    private async Task<ExpoReply> ReadAnswerAsync(HttpResponseMessage response, CancellationToken ct)
    {
        if (await ReadJsonAsync(response, ct) is { ValueKind: JsonValueKind.Object } root && root.TryGetProperty("data", out var data))
        {
            return new ExpoReply(ExpoOutcome.Answered, data);
        }

        logger.LogError("Expo answered HTTP {StatusCode} without data", (int)response.StatusCode);
        return new ExpoReply(ExpoOutcome.Refused);
    }

    private async Task<ExpoReply> ReadFailureAsync(HttpResponseMessage response, CancellationToken ct)
    {
        var (code, message) = FirstError(await ReadJsonAsync(response, ct));
        logger.LogError("Expo answered HTTP {StatusCode}: {ErrorCode} {ErrorMessage}", (int)response.StatusCode, code, message);

        var canWorkLater = response.StatusCode == HttpStatusCode.TooManyRequests || response.StatusCode >= HttpStatusCode.InternalServerError;
        return new ExpoReply(canWorkLater ? ExpoOutcome.TryAgain : ExpoOutcome.Refused, RetryAfter: response.Headers.RetryAfter?.Delta);
    }

    private static (string? Code, string? Message) FirstError(JsonElement? root)
    {
        if (root is not { ValueKind: JsonValueKind.Object } json
            || !json.TryGetProperty("errors", out var errors)
            || errors.ValueKind != JsonValueKind.Array
            || errors.GetArrayLength() == 0)
        {
            return (null, null);
        }

        return (ExpoResult.Text(errors[0], "code"), ExpoResult.WithoutTokens(ExpoResult.Text(errors[0], "message")));
    }

    /// <returns>Null when the body is not JSON, such as the error page of a proxy.</returns>
    private static async Task<JsonElement?> ReadJsonAsync(HttpResponseMessage response, CancellationToken ct)
    {
        try
        {
            await using var stream = await response.Content.ReadAsStreamAsync(ct);
            using var document = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
            return document.RootElement.Clone();
        }
        catch (JsonException)
        {
            return null;
        }
    }
}

/// <summary>What Expo says about one message: a ticket when it was sent, and a receipt later.</summary>
public sealed partial record ExpoResult(bool IsOk, string? Id, string? ErrorCode, string? Message)
{
    /// <summary>The app was removed from the phone, or its token changed. No other error says something about the token.</summary>
    public const string DeviceNotRegistered = "DeviceNotRegistered";
    public const string RateExceeded = "MessageRateExceeded";

    private const int ShownTokenLetters = 4;
    private const int MaxMessageLength = 300;

    public static ExpoResult Read(JsonElement json)
    {
        var error = json.ValueKind == JsonValueKind.Object && json.TryGetProperty("details", out var details) ? Text(details, "error") : null;
        return new ExpoResult(Text(json, "status") == "ok", Text(json, "id"), error, Text(json, "message"));
    }

    public string? SafeMessage(string token) => WithoutTokens(Message?.Replace(token, Mask(token), StringComparison.Ordinal));

    internal static string? Text(JsonElement json, string name)
        => json.ValueKind == JsonValueKind.Object && json.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    /// <summary>Whoever holds a whole token can send to that phone, so a log shows only its first letters.</summary>
    public static string Mask(string token)
    {
        var start = token.IndexOf('[') + 1;
        return token[..Math.Min(start + ShownTokenLetters, token.Length / 2)] + "…";
    }

    internal static string? WithoutTokens(string? message)
    {
        if (message is null)
        {
            return null;
        }

        var safe = ExpoToken().Replace(message, match => Mask(match.Value));
        return safe.Length <= MaxMessageLength ? safe : safe[..MaxMessageLength] + "…";
    }

    [GeneratedRegex(@"Expo(nent)?PushToken\[[^\]\s]*\]?")]
    private static partial Regex ExpoToken();
}

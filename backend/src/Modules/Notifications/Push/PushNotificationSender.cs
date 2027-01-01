using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Platform.Modules.Notifications.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Notifications.Push;

public sealed class PushNotificationOptions
{
    public const string SectionName = "Push";
    public bool ExpoEnabled { get; set; }
    public string ExpoEndpoint { get; set; } = "https://exp.host/--/api/v2/push/send";
    public string ExpoReceiptsEndpoint { get; set; } = "https://exp.host/--/api/v2/push/getReceipts";
    public string? ExpoAccessToken { get; set; }

    /// <summary>The wait before the first retry. The second one waits three times as long.</summary>
    public TimeSpan RetryDelay { get; set; } = TimeSpan.FromSeconds(1);

    /// <summary>Expo knows what Google and Apple answered about 15 minutes after a message was sent.</summary>
    public TimeSpan ReceiptDelay { get; set; } = TimeSpan.FromMinutes(15);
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

/// <param name="DeliveredCount">The messages that Expo accepted.</param>
public sealed record PushDispatchSummary(
    int AttemptedCount,
    int DeliveredCount,
    IReadOnlyList<string> InvalidTokens);

public interface IPushNotificationSender
{
    Task<PushDispatchSummary> SendBatchAsync(IReadOnlyList<PushPayload> messages, CancellationToken ct = default);
}

/// <summary>
/// Sends to phones through the Expo Push API, which passes the messages on to Google and Apple.
/// When Push:ExpoEnabled is false it only writes a log line and makes no outbound call.
/// </summary>
public sealed class ExpoPushNotificationSender(
    ExpoPushClient expo,
    PushReceiptQueue receipts,
    IOptions<PushNotificationOptions> options,
    IDateTimeProvider clock,
    ILogger<ExpoPushNotificationSender> logger) : IPushNotificationSender
{
    /// <summary>The app creates this channel. Android shows no banner for a channel of lower importance.</summary>
    public const string AndroidChannelId = "yallabroker-alerts-v1";

    private const int MaxBatchSize = 100;
    private const int MaxRetries = 2;
    private const int BackoffFactor = 3;
    private const int MaxTitleLength = 200;

    /// <summary>Google and Apple refuse a message over 4096 bytes, and an Arabic letter takes two.</summary>
    private const int MaxBodyLength = 500;

    /// <summary>A phone that was off for longer finds the notification in the app.</summary>
    private static readonly int TimeToLiveSeconds = (int)TimeSpan.FromDays(1).TotalSeconds;
    private static readonly TimeSpan LongestDelay = TimeSpan.FromSeconds(10);

    public async Task<PushDispatchSummary> SendBatchAsync(IReadOnlyList<PushPayload> messages, CancellationToken ct = default)
    {
        if (messages.Count == 0)
        {
            return new PushDispatchSummary(0, 0, []);
        }

        if (!options.Value.ExpoEnabled)
        {
            logger.LogInformation(
                "Push delivery simulated (Push:ExpoEnabled=false) for {Count} device(s), first type {Type}",
                messages.Count, messages[0].Type);
            return new PushDispatchSummary(messages.Count, messages.Count, []);
        }

        var tally = new Tally();
        var tried = 0;
        foreach (var chunk in messages.Chunk(MaxBatchSize))
        {
            tried += chunk.Length;
            if (!await SendChunkAsync(chunk, tally, ct))
            {
                // Waiting again for every chunk would hold up the other notifications.
                logger.LogError("Expo is out of reach. {Count} push message(s) were not tried", messages.Count - tried);
                break;
            }
        }

        return new PushDispatchSummary(messages.Count, tally.Accepted, tally.InvalidTokens);
    }

    private sealed class Tally
    {
        public int Accepted { get; set; }
        public List<string> InvalidTokens { get; } = [];
    }

    /// <returns>False when Expo did not answer, so the next chunk has no chance either.</returns>
    private async Task<bool> SendChunkAsync(IReadOnlyList<PushPayload> chunk, Tally tally, CancellationToken ct)
    {
        var waiting = chunk;
        for (var retry = 0; ; retry++)
        {
            var sentAtUtc = clock.UtcNow;
            var reply = await expo.PostAsync(options.Value.ExpoEndpoint, waiting.Select(ToWire).ToArray(), ct);
            if (reply.Outcome == ExpoOutcome.Refused)
            {
                logger.LogError("Expo refused {Count} push message(s)", waiting.Count);
                return true;
            }

            if (reply.Outcome == ExpoOutcome.Answered)
            {
                waiting = ReadTickets(waiting, reply.Data, sentAtUtc, tally);
                if (waiting.Count == 0)
                {
                    return true;
                }
            }

            if (retry == MaxRetries)
            {
                logger.LogError("Gave up on {Count} push message(s) after {Retries} retries", waiting.Count, MaxRetries);
                return reply.Outcome == ExpoOutcome.Answered;
            }

            await Task.Delay(DelayBefore(retry, reply.RetryAfter), ct);
        }
    }

    private TimeSpan DelayBefore(int retry, TimeSpan? askedFor)
    {
        var delay = options.Value.RetryDelay * Math.Pow(BackoffFactor, retry);
        if (askedFor > delay)
        {
            delay = askedFor.Value;
        }

        return delay < LongestDelay ? delay : LongestDelay;
    }

    /// <summary>Expo answers with one ticket for each message, in the same order.</summary>
    /// <returns>The messages to send again.</returns>
    private List<PushPayload> ReadTickets(IReadOnlyList<PushPayload> sent, JsonElement data, DateTime sentAtUtc, Tally tally)
    {
        var tickets = data.ValueKind == JsonValueKind.Array ? data.EnumerateArray().ToList() : [];
        if (tickets.Count != sent.Count)
        {
            logger.LogError("Expo answered with {Tickets} ticket(s) for {Count} push message(s)", tickets.Count, sent.Count);
        }

        var again = new List<PushPayload>();
        var notQueued = 0;
        foreach (var (message, json) in sent.Zip(tickets))
        {
            var ticket = ExpoResult.Read(json);
            if (ticket.IsOk)
            {
                tally.Accepted++;
                if (ticket.Id is not null
                    && !receipts.TryAdd(new PushTicket(ticket.Id, message.Token, message.NotificationId, sentAtUtc, sentAtUtc + options.Value.ReceiptDelay)))
                {
                    notQueued++;
                }

                continue;
            }

            if (ticket.ErrorCode == ExpoResult.RateExceeded)
            {
                again.Add(message);
                continue;
            }

            logger.LogError(
                "Expo did not accept notification {NotificationId} for {Token}: {ErrorCode} {ErrorMessage}",
                message.NotificationId, ExpoResult.Mask(message.Token), ticket.ErrorCode, ticket.SafeMessage(message.Token));
            if (ticket.ErrorCode == ExpoResult.DeviceNotRegistered)
            {
                tally.InvalidTokens.Add(message.Token);
            }
        }

        if (again.Count > 0)
        {
            logger.LogWarning("Expo asked to slow down for {Count} push message(s): {ErrorCode}", again.Count, ExpoResult.RateExceeded);
        }

        if (notQueued > 0)
        {
            logger.LogWarning("The receipt queue is full. {Count} push message(s) will not be checked", notQueued);
        }

        return again;
    }

    private static WireMessage ToWire(PushPayload message)
    {
        var id = message.NotificationId.ToString("N");
        return new WireMessage(
            message.Token,
            Shorten(message.Title, MaxTitleLength),
            Shorten(message.Body, MaxBodyLength),
            Sound: "default",
            Priority: WakesThePhone(message) ? "high" : "default",
            AndroidChannelId,
            TimeToLiveSeconds,
            // After a timeout we do not know if Expo took the message. With these the phone shows a repeat once.
            // Google keeps only four collapse ids for a phone that is off, so Android gets the tag alone.
            Tag: id,
            CollapseId: message.Platform == PushPlatform.Ios ? id : null,
            new WireData(message.NotificationId, (byte)message.Type, message.DeepLink));
    }

    /// <summary>Android holds back other messages while the phone sleeps. Somebody waits for an answer to these.</summary>
    private static bool WakesThePhone(PushPayload message)
        => message.Priority == NotificationPriority.High
            || message.Type is NotificationType.NewChatMessage
                or NotificationType.HumanReply
                or NotificationType.LeadAccepted
                or NotificationType.LeadRejected
                or NotificationType.LeadUpdated
                or NotificationType.DealStatusChanged;

    private static string Shorten(string text, int maxLength)
    {
        if (text.Length <= maxLength)
        {
            return text;
        }

        var end = char.IsHighSurrogate(text[maxLength - 1]) ? maxLength - 1 : maxLength;
        return text[..end] + "…";
    }

    private sealed record WireMessage(
        string To,
        string Title,
        string Body,
        string Sound,
        string Priority,
        string ChannelId,
        int Ttl,
        string Tag,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? CollapseId,
        WireData Data);

    private sealed record WireData(Guid NotificationId, byte Type, string DeepLink);
}

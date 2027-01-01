using System.Text.Json;
using System.Threading.Channels;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Notifications.Push;

/// <summary>A message that Expo accepted. Its receipt says later whether Google or Apple took it.</summary>
public sealed record PushTicket(string Id, string Token, Guid NotificationId, DateTime SentAtUtc, DateTime CheckAtUtc, int Checks = 0);

/// <summary>The tickets to check, oldest first. They live in memory: a restart loses the check, not the message.</summary>
public sealed class PushReceiptQueue(int capacity = PushReceiptQueue.DefaultCapacity)
{
    private const int DefaultCapacity = 10_000;

    private readonly Channel<PushTicket> _tickets = Channel.CreateBounded<PushTicket>(
        new BoundedChannelOptions(capacity) { SingleReader = true });

    /// <returns>False when the queue is full.</returns>
    public bool TryAdd(PushTicket ticket) => _tickets.Writer.TryWrite(ticket);

    public IReadOnlyList<PushTicket> TakeDue(DateTime utcNow, int max)
    {
        var due = new List<PushTicket>();
        while (due.Count < max
            && _tickets.Reader.TryPeek(out var next)
            && next.CheckAtUtc <= utcNow
            && _tickets.Reader.TryRead(out var ticket))
        {
            due.Add(ticket);
        }

        return due;
    }
}

/// <summary>Reads the receipts that are due, logs what Google or Apple refused, and forgets phones that are gone.</summary>
public sealed class PushReceiptChecker(
    PushReceiptQueue queue,
    ExpoPushClient expo,
    IPushTokenCleaner tokens,
    IOptions<PushNotificationOptions> options,
    IDateTimeProvider clock,
    ILogger<PushReceiptChecker> logger)
{
    private const int MaxIdsPerRequest = 1000;
    private const int MaxChecks = 3;

    public async Task CheckDueAsync(CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        while (queue.TakeDue(now, MaxIdsPerRequest) is { Count: > 0 } due)
        {
            var reply = await expo.PostAsync(options.Value.ExpoReceiptsEndpoint, new { ids = due.Select(t => t.Id).ToArray() }, ct);
            if (reply.Outcome == ExpoOutcome.Refused)
            {
                logger.LogError("Expo refused to give {Count} push receipt(s)", due.Count);
                continue;
            }

            await ReadReceiptsAsync(due, reply.Data, ct);
        }
    }

    private async Task ReadReceiptsAsync(IReadOnlyList<PushTicket> due, JsonElement receipts, CancellationToken ct)
    {
        var gone = new List<PushTicket>();
        var missing = new List<PushTicket>();
        foreach (var ticket in due)
        {
            if (receipts.ValueKind != JsonValueKind.Object || !receipts.TryGetProperty(ticket.Id, out var json))
            {
                missing.Add(ticket);
                continue;
            }

            var receipt = ExpoResult.Read(json);
            if (receipt.IsOk)
            {
                continue;
            }

            logger.LogError(
                "Notification {NotificationId} did not reach {Token}: {ErrorCode} {ErrorMessage}",
                ticket.NotificationId, ExpoResult.Mask(ticket.Token), receipt.ErrorCode, receipt.SafeMessage(ticket.Token));
            if (receipt.ErrorCode == ExpoResult.DeviceNotRegistered)
            {
                gone.Add(ticket);
            }
        }

        CheckLater(missing);
        if (gone.Count > 0)
        {
            await tokens.RemoveAsync(gone.Select(t => t.Token).ToArray(), gone.Min(t => t.SentAtUtc), ct);
        }
    }

    private void CheckLater(IReadOnlyList<PushTicket> missing)
    {
        var checkAtUtc = clock.UtcNow + options.Value.ReceiptDelay;
        var dropped = missing.Count(t => t.Checks + 1 >= MaxChecks || !queue.TryAdd(t with { CheckAtUtc = checkAtUtc, Checks = t.Checks + 1 }));
        if (dropped > 0)
        {
            logger.LogWarning("Expo gave no receipt for {Count} push message(s)", dropped);
        }
    }
}

public sealed class PushReceiptWorker(
    IServiceScopeFactory scopes,
    IOptions<PushNotificationOptions> options,
    ILogger<PushReceiptWorker> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.ExpoEnabled)
        {
            logger.LogWarning("Push notifications are OFF (Push:ExpoEnabled=false). Phones receive nothing");
            return;
        }

        logger.LogInformation(
            "Push notifications are ON through Expo, access token set: {HasAccessToken}",
            !string.IsNullOrWhiteSpace(options.Value.ExpoAccessToken));

        using var timer = new PeriodicTimer(Interval);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<PushReceiptChecker>().CheckDueAsync(stoppingToken);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                // The database may be restarting. The next tick goes on with the next receipts.
                logger.LogError(ex, "Reading push receipts failed");
            }
        }
    }
}

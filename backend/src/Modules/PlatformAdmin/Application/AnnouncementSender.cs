using System.Threading.Channels;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.PlatformAdmin.Application;

/// <summary>Sends the notifications of an announcement when its start time comes.</summary>
public sealed class AnnouncementSender(PlatformAdminDbContext db, IAnnouncementBroadcastBridge broadcast, TenantContext tenant, IDateTimeProvider clock)
{
    private const int BatchSize = 20;

    public async Task<int> SendDueAsync(CancellationToken ct = default)
    {
        tenant.SetSystemWorkerContext("announcement-sender");
        var now = clock.UtcNow;
        var due = await db.PlatformAnnouncements
            .Where(a => a.NotifyWhenStarted && a.IsActive && a.StartsAtUtc <= now)
            .OrderBy(a => a.StartsAtUtc).Take(BatchSize).ToListAsync(ct);
        foreach (var announcement in due)
        {
            // The broadcast itself skips people who already got this announcement, so a second run is harmless.
            var count = await broadcast.BroadcastPlatformAnnouncementAsync(
                announcement.Id, announcement.TitleEn, announcement.TitleAr, announcement.BodyEn, announcement.BodyAr, (byte)announcement.Audience, ct);
            announcement.RecordBroadcast(count);
            await db.SaveChangesAsync(ct);
        }

        return due.Count;
    }
}

/// <summary>Says that an announcement was saved, so that one which starts now does not wait for the next look.</summary>
public sealed class AnnouncementSignal
{
    private readonly Channel<bool> _saved = Channel.CreateBounded<bool>(new BoundedChannelOptions(1) { FullMode = BoundedChannelFullMode.DropWrite });

    public void Wake() => _saved.Writer.TryWrite(true);

    public async Task WaitAsync(TimeSpan atMost, CancellationToken ct)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(atMost);
        try
        {
            await _saved.Reader.ReadAsync(limit.Token);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
        }
    }
}

public sealed class AnnouncementWorker(IServiceScopeFactory scopes, AnnouncementSignal signal, ILogger<AnnouncementWorker> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (true)
        {
            await signal.WaitAsync(Interval, stoppingToken);
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<AnnouncementSender>().SendDueAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // The next tick tries again.
                logger.LogError(ex, "Sending scheduled announcements failed");
            }
        }
    }
}

using System.Collections.Concurrent;
using Platform.Modules.Notifications.Push;

namespace Platform.IntegrationTests;

public sealed class RecordingPushSender : IPushNotificationSender
{
    private readonly ConcurrentQueue<PushPayload> _sent = new();

    public IReadOnlyList<PushPayload> Sent => _sent.ToArray();

    public void Clear()
    {
        while (_sent.TryDequeue(out _))
        {
        }
    }

    public Task<PushDispatchSummary> SendBatchAsync(IReadOnlyList<PushPayload> messages, CancellationToken ct = default)
    {
        foreach (var m in messages)
        {
            _sent.Enqueue(m);
        }

        return Task.FromResult(new PushDispatchSummary(messages.Count, messages.Count, []));
    }
}

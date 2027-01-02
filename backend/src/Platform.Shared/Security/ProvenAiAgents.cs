using System.Collections.Concurrent;

namespace Platform.Shared.Security;

/// <summary>
/// The agent keys whose signature was right since the server started. Only they get the wide allowance of an AI agent:
/// a caller that invents keys stays under the allowance of its address.
/// </summary>
public sealed class ProvenAiAgents
{
    private const int MaxKeys = 20_000;
    private readonly ConcurrentDictionary<string, byte> _keys = new(StringComparer.Ordinal);

    public bool Contains(string? agentKey) => agentKey is not null && _keys.ContainsKey(agentKey);

    public void Add(string agentKey)
    {
        if (_keys.Count >= MaxKeys)
        {
            _keys.Clear();
        }

        _keys.TryAdd(agentKey, 0);
    }
}

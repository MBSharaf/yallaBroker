using System.Text.Json;
using System.Text.Json.Serialization;

namespace Platform.Shared.Auditing;

/// <summary>
/// Serializes structured audit payloads safely via System.Text.Json (preventing broken JSON
/// or injection when user-supplied names contain quotes, backslashes, or control characters).
/// </summary>
public static class AuditJson
{
    private static readonly JsonSerializerOptions Options = CreateOptions();

    private static JsonSerializerOptions CreateOptions()
    {
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        options.Converters.Add(new JsonStringEnumConverter());
        return options;
    }

    public static string Serialize<T>(T value) => JsonSerializer.Serialize(value, Options);
}

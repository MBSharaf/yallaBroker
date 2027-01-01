using System.Text.Json;
using Platform.Modules.Catalog.Application.Drawings;

namespace Platform.TestSupport;

/// <summary>The example that the AI team works with. The tests read the same file, so it cannot fall behind the code.</summary>
public static class SampleDrawing
{
    public const int Width = 880;
    public const int Height = 1100;

    public static DrawingResult Result() => JsonSerializer.Deserialize<DrawingResult>(File.ReadAllText(PathOf("result.example.json")), JsonSerializerOptions.Web)!;

    public static DrawingItem Plan() => Result().Items![0];

    private static string PathOf(string name)
    {
        var folder = new DirectoryInfo(AppContext.BaseDirectory);
        while (folder is not null && !Directory.Exists(Path.Combine(folder.FullName, "docs", "n8n-drawings")))
        {
            folder = folder.Parent;
        }

        return Path.Combine(folder!.FullName, "docs", "n8n-drawings", name);
    }
}

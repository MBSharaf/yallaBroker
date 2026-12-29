namespace Platform.Shared.Primitives;

/// <summary>A number with its noun in the right Arabic form: "سنة واحدة", "سنتين", "5 سنين", "12 سنة".</summary>
public static class ArabicCount
{
    public static string Years(int count) => Of(count, "سنة واحدة", "سنتين", "سنين", "سنة");
    public static string Rooms(int count) => Of(count, "غرفة واحدة", "غرفتين", "غرف", "غرفة");
    public static string Units(int count) => Of(count, "وحدة واحدة", "وحدتين", "وحدات", "وحدة");
    public static string Hours(int count) => Of(count, "ساعة واحدة", "ساعتين", "ساعات", "ساعة");
    public static string Clients(int count) => Of(count, "عميل واحد", "عميلين", "عملاء", "عميل");

    private static string Of(int count, string one, string two, string few, string many) => count switch
    {
        1 => one,
        2 => two,
        _ => $"{count} {(count % 100 is >= 3 and <= 10 ? few : many)}"
    };
}

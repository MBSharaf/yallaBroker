using System.Globalization;
using System.Text;

namespace Platform.Modules.Catalog.Application.Import;

public static class SheetFields
{
    public const string Code = "code";
    public const string Type = "type";
    public const string Area = "areaSqm";
    public const string Price = "price";
    public const string DownPayment = "downPayment";
    public const string Status = "status";
    public const string Bedrooms = "bedrooms";
    public const string Bathrooms = "bathrooms";
    public const string Floor = "floor";
    public const string View = "view";
    public const string Finishing = "finishing";
    public const string InstallmentYears = "installmentYears";
    public const string Commission = "commission";
    public const string Photos = "photos";

    public static readonly string[] All =
        [Code, Price, Area, Status, Type, DownPayment, Bedrooms, Bathrooms, Floor, View, Finishing, InstallmentYears, Commission, Photos];
}

/// <summary>Recognizes the columns of a price sheet by their Arabic or English titles.</summary>
public static class ColumnMatcher
{
    /// <summary>In order of choice. A longer word that matches wins, so "سعر المتر" is never taken for the price.</summary>
    private static readonly (string? Field, string[] Words)[] Dictionary =
    [
        (null, ["سعر المتر", "price per meter", "price per sqm", "price/m", "meter price", "م/السعر", "اجمالي القسط", "القسط", "installment", "project", "المشروع", "maintenance", "الصيانه", "garden", "الحديقه"]),
        (SheetFields.Code, ["كود الوحده", "رقم الوحده", "كود", "unit code", "unit no", "unit number", "unit id", "unit #", "code", "unit", "الوحده"]),
        (SheetFields.Type, ["نوع الوحده", "النوع", "unit type", "type", "النموذج", "model"]),
        (SheetFields.Area, ["المساحه", "مساحه", "area", "bua", "built up", "sqm", "size"]),
        (SheetFields.DownPayment, ["المقدم", "مقدم", "down payment", "downpayment", "dp"]),
        (SheetFields.InstallmentYears, ["سنوات التقسيط", "سنين التقسيط", "مده التقسيط", "عدد السنوات", "installment years", "payment years", "years"]),
        (SheetFields.Commission, ["عموله البروكر", "نسبه العموله", "العموله", "عموله", "broker commission", "commission rate", "commission", "comm"]),
        (SheetFields.Photos, ["لينك الصور", "لينكات الصور", "روابط الصور", "رابط الصوره", "لينك الصوره", "الصور", "صور", "الصوره", "image url", "image urls", "photo url", "image links", "images", "photos", "image", "photo", "pictures"]),
        (SheetFields.Price, ["السعر الاجمالي", "اجمالي السعر", "سعر الوحده", "السعر", "سعر", "total price", "unit price", "price", "الاجمالي"]),
        (SheetFields.Status, ["حاله الوحده", "الحاله", "حاله", "status", "availability", "available", "متاح"]),
        (SheetFields.Bedrooms, ["غرف النوم", "عدد الغرف", "الغرف", "غرف", "bedrooms", "bedroom", "beds", "rooms"]),
        (SheetFields.Bathrooms, ["الحمامات", "حمامات", "حمام", "bathrooms", "bathroom", "baths"]),
        (SheetFields.Floor, ["الدور", "الطابق", "floor", "level"]),
        (SheetFields.View, ["الاطلاله", "اطلاله", "الفيو", "فيو", "view"]),
        (SheetFields.Finishing, ["التشطيب", "تشطيب", "finishing", "finish"])
    ];

    /// <returns>Our field name to the title of its column.</returns>
    public static Dictionary<string, string> Match(IReadOnlyList<string> headers)
    {
        var best = new Dictionary<string, (string Header, int Score)>();
        foreach (var header in headers)
        {
            var title = Normalize(header);
            var (field, score) = Dictionary
                .SelectMany(entry => entry.Words.Select(word => (entry.Field, Score: ScoreOf(title, word))))
                .MaxBy(match => match.Score);
            if (field is not null && score > 0 && (!best.TryGetValue(field, out var current) || score > current.Score))
            {
                best[field] = (header, score);
            }
        }

        return best.ToDictionary(pair => pair.Key, pair => pair.Value.Header);
    }

    private static int ScoreOf(string title, string word)
        => title == word ? 1000 + word.Length
            : $" {title} ".Contains($" {word} ", StringComparison.Ordinal) ? 100 + word.Length
            : 0;

    /// <summary>Lower case, without accents, and with one spelling for the Arabic letters people mix up.</summary>
    public static string Normalize(string text)
    {
        var result = new StringBuilder(text.Length);
        foreach (var c in text.ToLowerInvariant().Normalize(NormalizationForm.FormKC))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark || c == 'ـ')
            {
                continue;
            }

            result.Append(c switch
            {
                'أ' or 'إ' or 'آ' => 'ا',
                'ة' => 'ه',
                'ى' => 'ي',
                '_' or '-' or '(' or ')' or ':' or '.' or ',' or '،' => ' ',
                _ => c
            });
        }

        return string.Join(' ', result.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries));
    }
}

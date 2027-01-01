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
    public const string Phase = "phase";
    public const string Building = "building";
    public const string ModelCode = "modelCode";
    public const string FloorPosition = "floorPosition";
    public const string FacesStreet = "facesStreet";
    public const string Facing = "facing";
    public const string OutdoorArea = "outdoorAreaSqm";
    public const string MaintenanceDeposit = "maintenanceDeposit";
    public const string DeliveryPayment = "deliveryPayment";
    public const string PaymentFrequency = "paymentFrequency";

    /// <summary>Fields that mappings from before 31 December 2026 do not know.</summary>
    public static readonly string[] Added =
        [Phase, Building, ModelCode, FloorPosition, FacesStreet, Facing, OutdoorArea, MaintenanceDeposit, DeliveryPayment, PaymentFrequency];

    public static readonly string[] All =
        [Code, Price, Area, Status, Type, DownPayment, Bedrooms, Bathrooms, Floor, View, Finishing, InstallmentYears, Commission, Photos, .. Added];
}

/// <summary>Recognizes the columns of a price sheet by their Arabic or English titles.</summary>
public static class ColumnMatcher
{
    /// <summary>In order of choice. A longer word that matches wins, so "سعر المتر" is never taken for the price.</summary>
    private static readonly (string? Field, string[] Words)[] Dictionary =
    [
        (null, ["سعر المتر", "price per meter", "price per sqm", "price/m", "meter price", "م/السعر", "اجمالي القسط", "القسط", "installment", "project", "المشروع",
            "استلام المرحله", "تسليم المرحله", "phase delivery", "حاله المبني", "building status", "ادوار المبني", "building floors"]),
        (SheetFields.Code, ["كود الوحده", "رقم الوحده", "كود", "unit code", "unit no", "unit number", "unit id", "unit #", "code", "unit", "الوحده"]),
        (SheetFields.Type, ["نوع الوحده", "النوع", "unit type", "نوع المبني", "building type", "type"]),
        (SheetFields.Area, ["المساحه", "مساحه المبني", "مساحه", "building area", "area", "bua", "built up", "sqm", "size"]),
        (SheetFields.DownPayment, ["المقدم", "مقدم", "down payment", "downpayment", "dp"]),
        (SheetFields.InstallmentYears, ["سنوات التقسيط", "سنين التقسيط", "مده التقسيط", "عدد السنوات", "installment years", "payment years", "years"]),
        (SheetFields.Commission, ["عموله البروكر", "نسبه العموله", "العموله", "عموله", "broker commission", "commission rate", "commission", "comm"]),
        (SheetFields.Photos, ["لينك الصور", "لينكات الصور", "روابط الصور", "رابط الصوره", "لينك الصوره", "الصور", "صور", "الصوره", "image url", "image urls", "photo url", "image links", "images", "photos", "image", "photo", "pictures"]),
        (SheetFields.Price, ["السعر الاجمالي", "اجمالي السعر", "سعر الوحده", "السعر", "سعر", "total price", "unit price", "price", "الاجمالي"]),
        (SheetFields.Status, ["حاله الوحده", "الحاله", "حاله", "status", "availability", "available", "متاح"]),
        (SheetFields.Bedrooms, ["غرف النوم", "عدد الغرف", "الغرف", "غرف", "bedrooms", "bedroom", "beds", "rooms"]),
        (SheetFields.Bathrooms, ["الحمامات", "حمامات", "حمام", "bathrooms", "bathroom", "baths"]),
        (SheetFields.Floor, ["الدور", "الطابق", "floor", "level"]),
        (SheetFields.View, ["الاطلاله", "اطلاله", "الفيو", "فيو", "garden view", "view"]),
        (SheetFields.Finishing, ["التشطيب", "تشطيب", "finishing", "finish"]),
        (SheetFields.Phase, ["المرحله", "phase"]),
        (SheetFields.Building, ["رقم المبني", "المبني", "مبني", "رقم العماره", "العماره", "عماره", "البرج", "البلوك", "building no", "building", "bldg", "block", "tower"]),
        (SheetFields.ModelCode, ["كود النموذج", "النموذج", "نموذج", "model code", "unit model", "model"]),
        (SheetFields.FloorPosition, ["مكانها في الدور", "المكان في الدور", "مكان الوحده في الدور", "place on the floor", "position on floor", "floor position"]),
        (SheetFields.FacesStreet, ["علي شارع", "علي الشارع", "on a street", "on street", "faces street"]),
        (SheetFields.Facing, ["الواجهه", "واجهه", "الاتجاه", "facing", "orientation"]),
        (SheetFields.OutdoorArea, ["مساحه الحديقه", "الحديقه", "مساحه حديقه", "مساحه حديقه/روف", "حديقه/روف", "حديقه روف", "مساحه الروف", "الروف", "garden area", "garden", "roof area", "outdoor area"]),
        (SheetFields.MaintenanceDeposit, ["وديعه الصيانه", "الصيانه", "maintenance deposit", "maintenance"]),
        (SheetFields.DeliveryPayment, ["دفعه الاستلام", "دفعه التسليم", "payment on delivery", "delivery payment", "handover payment"]),
        (SheetFields.PaymentFrequency, ["تكرار القسط", "نظام القسط", "payment frequency", "installment frequency", "installments are paid"])
    ];

    private static readonly string[] PriceWords = ["السعر", "سعر", "price"];

    /// <summary>A price "with maintenance" or "of the garden" is neither the deposit nor the garden, and not the price of the unit.</summary>
    private static readonly (string? Field, string[] Words)[] PriceTitles =
        [(null, ["maintenance", "الصيانه", "garden", "الحديقه"]), .. Dictionary.Where(entry => !SheetFields.Added.Contains(entry.Field))];

    /// <returns>Our field name to the title of its column.</returns>
    public static Dictionary<string, string> Match(IReadOnlyList<string> headers)
    {
        var best = new Dictionary<string, (string Header, int Score)>();
        foreach (var header in headers)
        {
            var title = Normalize(header);
            var entries = PriceWords.Any(word => ScoreOf(title, word) > 0) ? PriceTitles : Dictionary;
            var (field, score) = entries
                .SelectMany(entry => entry.Words.Select(word => (entry.Field, Score: ScoreOf(title, word))))
                .MaxBy(match => match.Score);
            if (field is not null && score > 0 && (!best.TryGetValue(field, out var current) || score > current.Score))
            {
                best[field] = (header, score);
            }
        }

        return best.ToDictionary(pair => pair.Key, pair => pair.Value.Header);
    }

    /// <summary>A mapping that a developer confirmed earlier, plus the newer fields it could not know. Columns already in use stay as they are.</summary>
    public static Dictionary<string, string> WithAddedFields(IReadOnlyDictionary<string, string> remembered, IReadOnlyList<string> headers)
    {
        var mapping = new Dictionary<string, string>(remembered);
        foreach (var (field, header) in Match([.. headers.Except(remembered.Values)]).Where(pair => SheetFields.Added.Contains(pair.Key)))
        {
            mapping.TryAdd(field, header);
        }

        return mapping;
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

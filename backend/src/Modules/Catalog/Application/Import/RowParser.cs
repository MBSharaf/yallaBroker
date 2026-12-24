using System.Globalization;
using System.Text.RegularExpressions;
using Platform.Modules.Catalog.Domain;

namespace Platform.Modules.Catalog.Application.Import;

/// <summary>The values found in one row. Null means the sheet says nothing about that field.</summary>
public sealed record ParsedRow(
    string Code, UnitType? Type, decimal? AreaSqm, decimal? Price, decimal? DownPayment, UnitStatus? Status,
    int? Bedrooms, int? Bathrooms, string? Floor, string? View, string? Finishing, decimal? DownPaymentPercent = null,
    int? InstallmentYears = null, decimal? CommissionPercent = null, IReadOnlyList<string>? Photos = null);

public static partial class RowParser
{
    private const decimal MaxPlainFraction = 0.15m;

    private static readonly (UnitType Type, string[] Words)[] Types =
    [
        (UnitType.TownHouse, ["town", "تاون"]),
        (UnitType.TwinHouse, ["twin", "توين"]),
        (UnitType.Penthouse, ["pent", "بنتهاوس", "روف"]),
        (UnitType.Duplex, ["duplex", "دوبلكس"]),
        (UnitType.Studio, ["studio", "ستوديو", "استوديو"]),
        (UnitType.Chalet, ["chalet", "شاليه"]),
        (UnitType.Villa, ["villa", "standalone", "فيلا", "فيللا"]),
        (UnitType.Office, ["office", "admin", "مكتب", "اداري"]),
        (UnitType.Clinic, ["clinic", "medical", "عياده", "طبي"]),
        (UnitType.Shop, ["shop", "retail", "store", "محل", "تجاري"]),
        (UnitType.Apartment, ["apartment", "flat", "apt", "شقه"])
    ];

    // "Unavailable" contains "available", so the negative words come first.
    private static readonly (UnitStatus Status, string[] Words)[] Statuses =
    [
        (UnitStatus.Suspended, ["unavailable", "not available", "suspended", "غير متاح", "موقوف", "موقوفه"]),
        (UnitStatus.Sold, ["sold", "مباع", "مباعه", "تم البيع", "اتباعت"]),
        (UnitStatus.Reserved, ["reserved", "hold", "on hold", "booked", "محجوز", "محجوزه", "حجز"]),
        (UnitStatus.Available, ["available", "open", "متاح", "متاحه"])
    ];

    /// <returns>The values, or the code of the first problem.</returns>
    public static (ParsedRow? Row, string? Error) Parse(
        IReadOnlyList<string> cells, IReadOnlyDictionary<string, string> mapping, IReadOnlyList<string> headers)
    {
        string? Cell(string field)
        {
            if (!mapping.TryGetValue(field, out var header))
            {
                return null;
            }

            var index = headers.Select((h, i) => (h, i)).Where(x => x.h == header).Select(x => (int?)x.i).FirstOrDefault();
            return index is { } i && i < cells.Count && cells[i].Length > 0 ? cells[i] : null;
        }

        var texts = new[] { SheetFields.Code, SheetFields.Floor, SheetFields.View, SheetFields.Finishing }.Select(Cell);
        if (texts.Any(IsFormula))
        {
            return (null, "FORMULA_NOT_ALLOWED");
        }

        if (Cell(SheetFields.Code) is not { } code)
        {
            return (null, "CODE_MISSING");
        }

        if (!TryNumber(Cell(SheetFields.Area), out var area, out _) || area is <= 0)
        {
            return (null, "AREA_INVALID");
        }

        if (!TryNumber(Cell(SheetFields.Price), out var price, out _) || price is <= 0 or > UnitDetailsValidator.MaxPrice)
        {
            return (null, "PRICE_INVALID");
        }

        if (!TryNumber(Cell(SheetFields.DownPayment), out var down, out var isPercent) || down is < 0)
        {
            return (null, "DOWN_PAYMENT_INVALID");
        }

        decimal? downPercent = null;
        if (down is { } share && isPercent)
        {
            if (share > 100)
            {
                return (null, "DOWN_PAYMENT_INVALID");
            }

            downPercent = share;
            down = price is { } total ? Math.Round(total * share / 100, 2) : null;
        }

        if (!TryNumber(Cell(SheetFields.Bedrooms), out var bedrooms, out _)
            || !TryNumber(Cell(SheetFields.Bathrooms), out var bathrooms, out _)
            || bedrooms is { } b && (b < 0 || b != Math.Truncate(b))
            || bathrooms is { } ba && (ba < 0 || ba != Math.Truncate(ba)))
        {
            return (null, "ROOMS_INVALID");
        }

        if (!TryNumber(Cell(SheetFields.InstallmentYears), out var years, out _) || years is { } y && (y < 0 || y != Math.Truncate(y)))
        {
            return (null, "YEARS_INVALID");
        }

        if (!TryNumber(Cell(SheetFields.Commission), out var commission, out var isRate) || commission is < 0 or > 100)
        {
            return (null, "COMMISSION_INVALID");
        }

        // Excel keeps 3% as 0.03, and a file without number formats shows it that way.
        if (commission is > 0 and <= MaxPlainFraction && !isRate)
        {
            commission *= 100;
        }

        if (!PhotoLinks.TryRead(Cell(SheetFields.Photos), out var photos))
        {
            return (null, "IMAGES_INVALID");
        }

        UnitStatus? status = null;
        if (Cell(SheetFields.Status) is { } statusText && (status = Find(Statuses, statusText)) is null)
        {
            return (null, "STATUS_UNKNOWN");
        }

        var typeText = Cell(SheetFields.Type);
        return (new ParsedRow(
            code, typeText is null ? null : Find(Types, typeText) ?? UnitType.Other, area, price, down, status,
            (int?)bedrooms, (int?)bathrooms, Cell(SheetFields.Floor), Cell(SheetFields.View), Cell(SheetFields.Finishing), downPercent, (int?)years, commission, photos), null);
    }

    private static T? Find<T>((T Value, string[] Words)[] dictionary, string text)
        where T : struct
    {
        var normalized = ColumnMatcher.Normalize(text);
        foreach (var (value, words) in dictionary)
        {
            if (words.Any(word => normalized.Contains(word, StringComparison.Ordinal)))
            {
                return value;
            }
        }

        return null;
    }

    /// <summary>Text that a spreadsheet would run if we ever exported it again.</summary>
    private static bool IsFormula(string? text)
        => text is { Length: > 0 } && (text[0] is '=' or '@' || (text[0] is '+' or '-' && !decimal.TryParse(text, NumberStyles.Number, CultureInfo.InvariantCulture, out _)));

    /// <summary>Reads "7,450,000", "٧٬٤٥٠٬٠٠٠ جنيه", "7.45M", "165 م2" and "10%". An empty cell is a valid "nothing".</summary>
    public static bool TryNumber(string? text, out decimal? value, out bool isPercent)
    {
        value = null;
        isPercent = false;
        if (string.IsNullOrWhiteSpace(text))
        {
            return true;
        }

        var latin = string.Concat(text.Select(c => char.IsDigit(c) ? ((int)char.GetNumericValue(c)).ToString(CultureInfo.InvariantCulture) : c.ToString()))
            .Replace('٫', '.').Replace('٪', '%').Replace("٬", string.Empty).Replace("،", string.Empty);
        var match = NumberPattern().Match(latin);
        if (!match.Success || !decimal.TryParse(match.Groups["number"].Value.Replace(",", string.Empty).Replace(" ", string.Empty), NumberStyles.Number, CultureInfo.InvariantCulture, out var number))
        {
            return false;
        }

        isPercent = match.Groups["unit"].Value == "%";
        value = match.Groups["unit"].Value.ToLowerInvariant() is "m" or "million" or "مليون" ? number * 1_000_000 : number;
        return true;
    }

    [GeneratedRegex(@"^\s*(?:egp|le|l\.e\.?|جنيه|ج\.م\.?)?\s*(?<number>-?\d[\d, ]*(?:\.\d+)?)\s*(?:(?<unit>%|million|مليون|m)(?!\p{L}|2|²)|egp|le|l\.e\.?|جنيه|ج\.م\.?|sqm|m2|m²|متر|م2|م²|م|beds?|br|غرف|غرفه|غرفة|years?|yrs?|سنوات|سنين|سنه|سنة)?(?:\s*(?:egp|جنيه|ج\.م\.?|مربع))?\s*$", RegexOptions.IgnoreCase)]
    private static partial Regex NumberPattern();
}

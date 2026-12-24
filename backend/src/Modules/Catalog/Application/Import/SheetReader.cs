using System.Globalization;
using System.IO.Compression;
using System.Text;
using ClosedXML.Excel;
using CsvHelper;
using CsvHelper.Configuration;
using Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application.Import;

/// <summary>A price sheet as plain text. <c>Rows[i].Number</c> is the row number the user sees in Excel.</summary>
public sealed record Sheet(IReadOnlyList<string> Headers, IReadOnlyList<SheetRow> Rows);

public sealed record SheetRow(int Number, IReadOnlyList<string> Cells);

/// <summary>Reads .xlsx and .csv. Formulas are never run: only the value Excel stored next to them is read.</summary>
public static class SheetReader
{
    public const int MaxFileBytes = 5 * 1024 * 1024;
    public const int MaxRows = 2000;
    private const int MaxColumns = 60;
    private const int MaxCellLength = 4000;
    private const int HeaderSearchRows = 15;
    private const long MaxUnzippedBytes = 100L * 1024 * 1024;

    private static readonly Error Unreadable = Error.Validation("SHEET_UNREADABLE", "The file is damaged or is not an .xlsx or .csv file.");
    private static readonly Error TooLarge = Error.Validation("SHEET_TOO_LARGE", $"The file may hold at most {MaxRows} units and 5 MB.");
    private static readonly Error Empty = Error.Validation("SHEET_EMPTY", "The file has no units.");

    public static Result<Sheet> Read(string fileName, byte[] content)
    {
        if (content.Length > MaxFileBytes)
        {
            return TooLarge;
        }

        List<SheetRow> rows;
        try
        {
            switch (Path.GetExtension(fileName).ToLowerInvariant())
            {
                case ".xlsx" when UnzippedSize(content) > MaxUnzippedBytes:
                    return TooLarge;
                case ".xlsx":
                    rows = ReadExcel(content);
                    break;
                case ".csv":
                    rows = ReadCsv(content);
                    break;
                default:
                    return Unreadable;
            }
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            // The parsers throw many different types for a damaged file.
            return Unreadable;
        }

        rows.RemoveAll(r => r.Cells.All(c => c.Length == 0));

        // Sheets often start with a logo or a title, so the header is the row that names the most of our fields.
        var header = rows.Take(HeaderSearchRows).MaxBy(r => ColumnMatcher.Match(r.Cells).Count);
        if (header is null)
        {
            return Empty;
        }

        var data = rows.Where(r => r.Number > header.Number).ToList();
        return data.Count switch
        {
            0 => Empty,
            > MaxRows => TooLarge,
            _ => new Sheet(UniqueHeaders(header.Cells), data)
        };
    }

    /// <summary>A tiny .xlsx can unpack to gigabytes, so the size is checked before anything is parsed.</summary>
    private static long UnzippedSize(byte[] content)
    {
        using var zip = new ZipArchive(new MemoryStream(content), ZipArchiveMode.Read);
        return zip.Entries.Sum(e => e.Length);
    }

    private static List<SheetRow> ReadExcel(byte[] content)
    {
        using var book = new XLWorkbook(new MemoryStream(content));
        var used = book.Worksheets.FirstOrDefault(s => s.Visibility == XLWorksheetVisibility.Visible)?.RangeUsed();
        if (used is null)
        {
            return [];
        }

        var columns = Math.Min(used.ColumnCount(), MaxColumns);
        return used.Rows().Take(MaxRows + HeaderSearchRows + 1)
            .Select(row => new SheetRow(row.RowNumber(), Enumerable.Range(1, columns).Select(c => CellText(row.Cell(c))).ToList()))
            .ToList();
    }

    private static string CellText(IXLCell cell)
    {
        var value = cell.CachedValue;
        if (value.IsNumber)
        {
            var number = value.GetNumber();
            return cell.Style.NumberFormat.Format.Contains('%')
                ? (number * 100).ToString(CultureInfo.InvariantCulture) + "%"
                : ((decimal)number).ToString(CultureInfo.InvariantCulture);
        }

        return value.IsError ? string.Empty : Clean(value.ToString(CultureInfo.InvariantCulture));
    }

    private static List<SheetRow> ReadCsv(byte[] content)
    {
        using var reader = new StreamReader(new MemoryStream(content), new UTF8Encoding(false, throwOnInvalidBytes: true), detectEncodingFromByteOrderMarks: true);
        using var csv = new CsvParser(reader, new CsvConfiguration(CultureInfo.InvariantCulture) { DetectDelimiter = true, BadDataFound = null });
        var rows = new List<SheetRow>();
        while (rows.Count <= MaxRows + HeaderSearchRows && csv.Read())
        {
            rows.Add(new SheetRow(csv.Row, (csv.Record ?? []).Take(MaxColumns).Select(Clean).ToList()));
        }

        return rows;
    }

    private static string Clean(string? text)
    {
        var clean = new string((text ?? string.Empty).Select(c => char.IsControl(c) ? ' ' : c).ToArray()).Trim();
        return clean.Length <= MaxCellLength ? clean : clean[..MaxCellLength];
    }

    /// <summary>Names empty titles and repeated ones, because the mapping refers to columns by title.</summary>
    private static List<string> UniqueHeaders(IReadOnlyList<string> cells)
    {
        var headers = new List<string>();
        for (var i = 0; i < cells.Count; i++)
        {
            var name = cells[i].Length == 0 ? $"#{i + 1}" : cells[i];
            headers.Add(headers.Contains(name) ? $"{name} ({i + 1})" : name);
        }

        return headers;
    }
}

using ClosedXML.Excel;
using Microsoft.AspNetCore.Http;

namespace Platform.Infrastructure.Spreadsheets;

/// <param name="Rows">Text, numbers, dates or null. Text always stays text, so a value that starts with "=" never runs as a formula.</param>
public sealed record SheetData(string Name, IReadOnlyList<string> Headers, IReadOnlyList<IReadOnlyList<object?>> Rows);

/// <summary>Writes an Excel file with one table per sheet, readable from right to left when the reader works in Arabic.</summary>
public static class Workbook
{
    public const string ContentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    private const int MaxSheetName = 31;
    private const double MaxColumnWidth = 48;

    public static byte[] Write(IReadOnlyList<SheetData> sheets, bool rightToLeft)
    {
        using var workbook = new XLWorkbook();
        foreach (var sheet in sheets)
        {
            var worksheet = workbook.AddWorksheet(sheet.Name.Length <= MaxSheetName ? sheet.Name : sheet.Name[..MaxSheetName]);
            worksheet.RightToLeft = rightToLeft;
            for (var column = 0; column < sheet.Headers.Count; column++)
            {
                worksheet.Cell(1, column + 1).Value = sheet.Headers[column];
            }

            var header = worksheet.Range(1, 1, 1, sheet.Headers.Count);
            header.Style.Font.Bold = true;
            header.Style.Fill.BackgroundColor = XLColor.FromHtml("#0B1220");
            header.Style.Font.FontColor = XLColor.White;
            for (var row = 0; row < sheet.Rows.Count; row++)
            {
                for (var column = 0; column < sheet.Rows[row].Count; column++)
                {
                    Fill(worksheet.Cell(row + 2, column + 1), sheet.Rows[row][column]);
                }
            }

            worksheet.SheetView.FreezeRows(1);
            worksheet.Columns().AdjustToContents(1, Math.Min(sheet.Rows.Count + 1, 200), 8, MaxColumnWidth);
        }

        using var stream = new MemoryStream();
        workbook.SaveAs(stream);
        return stream.ToArray();
    }

    public static IResult Download(IReadOnlyList<SheetData> sheets, bool rightToLeft, string fileName)
        => Results.File(Write(sheets, rightToLeft), ContentType, fileName);

    private static void Fill(IXLCell cell, object? value)
    {
        switch (value)
        {
            case null:
                break;
            case decimal or int or long or double:
                cell.Value = Convert.ToDecimal(value, System.Globalization.CultureInfo.InvariantCulture);
                cell.Style.NumberFormat.Format = "#,##0.##";
                break;
            case DateTime date:
                cell.Value = date;
                cell.Style.NumberFormat.Format = "yyyy-mm-dd hh:mm";
                break;
            case DateOnly day:
                cell.Value = day.ToDateTime(TimeOnly.MinValue);
                cell.Style.NumberFormat.Format = "yyyy-mm-dd";
                break;
            default:
                cell.SetValue(value.ToString());
                break;
        }
    }
}

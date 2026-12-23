using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Spreadsheets;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;

namespace Platform.Modules.Catalog.Application;

/// <summary>The units of the caller's company, as an Excel file with a summary sheet.</summary>
public sealed class UnitExport(CatalogDbContext db, IDateTimeProvider clock)
{
    private const int MaxRows = 50_000;

    private static readonly Dictionary<UnitStatus, (string En, string Ar)> StatusNames = new()
    {
        [UnitStatus.Available] = ("Available", "متاحة"),
        [UnitStatus.Reserved] = ("Reserved", "محجوزة"),
        [UnitStatus.Sold] = ("Sold", "مباعة"),
        [UnitStatus.Suspended] = ("Stopped", "موقوفة")
    };

    public async Task<byte[]> WriteAsync(Guid? projectId, bool arabic, CancellationToken ct)
    {
        var rows = await db.Units.AsNoTracking()
            .Where(u => projectId == null || u.ProjectId == projectId)
            .OrderBy(u => u.Project!.Name).ThenBy(u => u.Code)
            .Take(MaxRows)
            .Select(u => new { Project = u.Project!.Name, u.Code, u.Type, u.AreaSqm, u.Bedrooms, u.Bathrooms, u.Floor, u.View, u.Finishing, u.Price, u.CurrencyCode, u.Status, u.UpdatedAtUtc })
            .ToListAsync(ct);
        string T(string en, string ar) => arabic ? ar : en;
        string Status(UnitStatus status) => arabic ? StatusNames[status].Ar : StatusNames[status].En;
        var summary = rows.GroupBy(u => (u.Project, u.CurrencyCode)).Select(g => (IReadOnlyList<object?>)
        [
            g.Key.Project, g.Count(), g.Count(u => u.Status == UnitStatus.Available), g.Count(u => u.Status == UnitStatus.Reserved), g.Count(u => u.Status == UnitStatus.Sold),
            g.Where(u => u.Status == UnitStatus.Available).Sum(u => u.Price), g.Key.CurrencyCode
        ]).ToList();
        var file = Workbook.Write(
        [
            new SheetData("Dashboard", [T("Project", "المشروع"), T("Units", "الوحدات"), T("Available", "متاحة"), T("Reserved", "محجوزة"), T("Sold", "مباعة"), T("Value of available", "قيمة المتاح"), T("Currency", "العملة")], summary),
            new SheetData(T("Units", "الوحدات"),
                [T("Project", "المشروع"), T("Unit", "الوحدة"), T("Type", "النوع"), T("Area", "المساحة"), T("Bedrooms", "الغرف"), T("Bathrooms", "الحمامات"), T("Floor", "الدور"),
                    T("View", "الإطلالة"), T("Finishing", "التشطيب"), T("Price", "السعر"), T("Currency", "العملة"), T("Status", "الحالة"), T("Last change", "آخر تغيير")],
                rows.Select(u => (IReadOnlyList<object?>)
                    [u.Project, u.Code, u.Type.ToString(), u.AreaSqm, u.Bedrooms, u.Bathrooms, u.Floor, u.View, u.Finishing, u.Price, u.CurrencyCode, Status(u.Status), u.UpdatedAtUtc]).ToList())
        ], arabic);
        db.AddAuditEntry(clock, new AuditEntry("UNITS_EXPORTED", nameof(Unit), projectId?.ToString() ?? "all", NewValuesJson: AuditJson.Serialize(new { Rows = rows.Count })));
        await db.SaveChangesAsync(ct);
        return file;
    }
}

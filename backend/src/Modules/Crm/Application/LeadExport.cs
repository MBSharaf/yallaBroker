using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Spreadsheets;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Primitives;

namespace Platform.Modules.Crm.Application;

/// <summary>The clients that the caller may see, as an Excel file with a summary sheet.</summary>
public sealed class LeadExport(CrmDbContext db, LeadService leads, ITenantContext caller, IDateTimeProvider clock)
{
    private const int MaxRows = 20_000;

    private static readonly Dictionary<LeadStatus, (string En, string Ar)> StatusNames = new()
    {
        [LeadStatus.Pending] = ("Waiting", "مستني رد"),
        [LeadStatus.UnderReview] = ("Under review", "تحت المراجعة"),
        [LeadStatus.Accepted] = ("Accepted", "اتقبل"),
        [LeadStatus.Rejected] = ("Refused", "اترفض"),
        [LeadStatus.UpdateRequested] = ("Needs an update", "مطلوب تحديث"),
        [LeadStatus.Converted] = ("Became a deal", "بقى صفقة"),
        [LeadStatus.Archived] = ("Archived", "مؤرشف")
    };

    public async Task<Result<byte[]>> WriteAsync(bool arabic, CancellationToken ct)
    {
        if (!caller.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType)
            || await leads.BuildScopedLeadsQueryAsync(tenantId, userId, companyType, ct) is not { } query)
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Missing required lead view permission.");
        }

        var rows = await query.OrderByDescending(l => l.SubmittedAtUtc).Take(MaxRows).ToListAsync(ct);
        string T(string en, string ar) => arabic ? ar : en;
        string Status(LeadStatus status) => arabic ? StatusNames[status].Ar : StatusNames[status].En;
        var file = Workbook.Write(
        [
            new SheetData("Dashboard", [T("Status", "الحالة"), T("Clients", "عدد العملاء")],
                rows.GroupBy(l => l.Status).OrderBy(g => g.Key).Select(g => (IReadOnlyList<object?>)[Status(g.Key), g.Count()]).ToList()),
            new SheetData(T("Clients", "العملاء"),
                [T("Number", "الرقم"), T("Registered", "اتسجل"), T("Client", "العميل"), T("Phone", "التليفون"), T("Project", "المشروع"), T("Unit", "الوحدة"),
                    T("Developer", "المطور"), T("Brokerage", "شركة التسويق"), T("Broker", "البروكر"), T("Employee", "الموظف المسؤول"), T("Budget", "الميزانية"), T("Status", "الحالة"), T("Protected until", "محمي لحد")],
                rows.Select(l => (IReadOnlyList<object?>)
                [
                    l.ReferenceCode, l.SubmittedAtUtc, l.CustomerFullName, l.CustomerPhone, l.ProjectName, l.UnitCode, l.DeveloperName, l.BrokerageName,
                    l.BrokerDisplayName, l.AssignedEmployeeDisplayName, l.CustomerBudget, Status(l.Status), l.ProtectedUntilUtc
                ]).ToList())
        ], arabic);

        // The file has the phone numbers of clients, so the log keeps who took it.
        db.AddAuditEntry(clock, new AuditEntry("CLIENTS_EXPORTED", nameof(Lead), tenantId.ToString(), NewValuesJson: AuditJson.Serialize(new { Rows = rows.Count })));
        await db.SaveChangesAsync(ct);
        return Result<byte[]>.Success(file);
    }
}

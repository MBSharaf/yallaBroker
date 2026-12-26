using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Spreadsheets;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Billing.Application;

/// <summary>Employees and projects: what counts against the plan today, and what was added in the chosen month.</summary>
public sealed record CompanyUsageRowDto(
    Guid CompanyId,
    string CompanyName,
    CompanyType CompanyType,
    string PlanCode,
    string? PlanNameEn,
    string? PlanNameAr,
    CompanyPlanState State,
    decimal? MonthlyAmount,
    string? CurrencyCode,
    DateTime? EndsAtUtc,
    int UsedSeats,
    int? MaxSeats,
    int AddedSeats,
    int UsedProjects,
    int? MaxProjects,
    int AddedProjects,
    int AiMessages,
    int? MonthlyAiMessages,
    int PurchasedAiMessages);

public sealed record CompanyUsageFilter(DateOnly? Month = null, CompanyType? Type = null, CompanyPlanState? State = null, string? Search = null);

public interface ICompanyUsageReportService
{
    Task<PagedResult<CompanyUsageRowDto>> ListAsync(CompanyUsageFilter filter, int page, int pageSize, CancellationToken ct = default);
    /// <summary>Every approved company, as it is in the running month.</summary>
    Task<IReadOnlyList<CompanyUsageRowDto>> ListAllAsync(CancellationToken ct = default);
    Task<byte[]> ExportAsync(CompanyUsageFilter filter, bool arabic, CancellationToken ct = default);
}

/// <summary>Every approved company with its plan and what it used, so the platform team can bill and follow up.</summary>
public sealed class CompanyUsageReportService(
    BillingDbContext db,
    ICompanyBillingProfileReader companies,
    ICompanySeatCounter seats,
    ICompanyProjectCounter projects,
    TenantContext tenant,
    IDateTimeProvider clock) : ICompanyUsageReportService
{
    private const int MaxPageSize = 100;

    public async Task<PagedResult<CompanyUsageRowDto>> ListAsync(CompanyUsageFilter filter, int page, int pageSize, CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);
        var rows = await RowsAsync(filter, ct);
        return new PagedResult<CompanyUsageRowDto>(rows.Skip((page - 1) * pageSize).Take(pageSize).ToList(), rows.Count, page, pageSize);
    }

    public async Task<IReadOnlyList<CompanyUsageRowDto>> ListAllAsync(CancellationToken ct = default)
        => await RowsAsync(new CompanyUsageFilter(), ct);

    public async Task<byte[]> ExportAsync(CompanyUsageFilter filter, bool arabic, CancellationToken ct = default)
    {
        var rows = await RowsAsync(filter, ct);
        string T(string english, string arabicText) => arabic ? arabicText : english;
        object Limit(int? value) => value is { } max ? max : T("No limit", "بلا حد");
        return Workbook.Write(
        [
            new SheetData(
                MonthOf(filter).ToString("yyyy-MM", CultureInfo.InvariantCulture),
                [
                    T("Company", "الشركة"), T("Type", "النوع"), T("Plan", "الباقة"), T("Status", "الحالة"), T("Monthly price", "السعر في الشهر"),
                    T("Currency", "العملة"), T("Ends", "بينتهي"), T("Employees", "الموظفين"), T("Employees allowed", "الموظفين المسموح"),
                    T("Employees added this month", "موظفين اتضافوا في الشهر"), T("Projects", "المشروعات"), T("Projects allowed", "المشروعات المسموح"),
                    T("Projects added this month", "مشروعات اتضافت في الشهر"), T("Assistant messages", "رسايل المساعد"),
                    T("Messages a month in the plan", "رسايل الباقة في الشهر"), T("Extra messages left", "رسايل إضافية باقية")
                ],
                rows.Select(r => (IReadOnlyList<object?>)
                [
                    r.CompanyName,
                    r.CompanyType == CompanyType.Developer ? T("Developer", "مطور") : T("Brokerage", "شركة تسويق"),
                    (arabic ? r.PlanNameAr : r.PlanNameEn) ?? r.PlanCode,
                    r.State switch
                    {
                        CompanyPlanState.Paid => T("Paid", "مدفوعة"),
                        CompanyPlanState.Grace => T("Days to pay", "في المهلة"),
                        CompanyPlanState.Stopped => T("Stopped", "متوقفة"),
                        _ => T("Free", "مجانية")
                    },
                    r.MonthlyAmount, r.CurrencyCode, r.EndsAtUtc, r.UsedSeats, Limit(r.MaxSeats), r.AddedSeats, r.UsedProjects, Limit(r.MaxProjects),
                    r.AddedProjects, r.AiMessages, Limit(r.MonthlyAiMessages), r.PurchasedAiMessages
                ]).ToList())
        ], arabic);
    }

    private DateOnly MonthOf(CompanyUsageFilter filter)
    {
        var day = filter.Month ?? DateOnly.FromDateTime(clock.UtcNow);
        return new DateOnly(day.Year, day.Month, 1);
    }

    private async Task<List<CompanyUsageRowDto>> RowsAsync(CompanyUsageFilter filter, CancellationToken ct)
    {
        using var bypass = tenant.BeginTemporarySystemBypass();
        var now = clock.UtcNow;
        var month = MonthOf(filter);
        var monthKey = TenantAiUsage.MonthKeyOf(month.ToDateTime(TimeOnly.MinValue));

        // One query for each fact, not one for each company.
        var listed = await companies.ListAsync(filter.Type, filter.Search, ct);
        var seatCounts = await seats.CountAsync(null, month, ct);
        var projectCounts = await projects.CountAsync(null, month, ct);
        var plans = await db.PricingPlans.AsNoTracking().ToDictionaryAsync(p => p.PlanCode, ct);
        var subscriptions = await db.TenantSubscriptions.AsNoTracking().ToDictionaryAsync(s => s.TenantId, ct);
        var extraSeats = await CompanyEntitlementService.PaidSeats(db, now)
            .GroupBy(t => t.TenantId)
            .Select(g => new { g.Key, Seats = g.Sum(t => t.Quantity) })
            .ToDictionaryAsync(g => g.Key, g => g.Seats, ct);
        var messages = await db.TenantAiMonths.AsNoTracking().Where(m => m.MonthKey == monthKey).ToDictionaryAsync(m => m.TenantId, m => m.Messages, ct);
        var purchased = await db.TenantAiUsages.AsNoTracking().ToDictionaryAsync(u => u.TenantId, u => u.PurchasedBalance, ct);

        return listed
            .Select(company =>
            {
                var id = company.Id;
                var subscription = subscriptions.GetValueOrDefault(id);
                var state = CompanyEntitlementService.StateOf(company.Profile, subscription?.PlanCode, subscription?.Status, subscription?.CurrentPeriodEndUtc, now);
                var plan = plans.GetValueOrDefault(state.PlanCode);
                var limits = CompanyEntitlementService.LimitsOf(company.Profile, state, plan, extraSeats.GetValueOrDefault(id));
                var seat = seatCounts.GetValueOrDefault(id) ?? CompanyCount.None;
                var project = projectCounts.GetValueOrDefault(id) ?? CompanyCount.None;
                var paid = limits.HasPaidPlan ? subscription : null;
                return new CompanyUsageRowDto(
                    id, company.Profile.Name, company.Profile.CompanyType, limits.PlanCode, plan?.NameEn, plan?.NameAr, limits.State,
                    paid?.LockedActualAmount, paid?.CurrencyCode, paid?.CurrentPeriodEndUtc ?? limits.WorksUntilUtc,
                    seat.Used, limits.MaxSeats, seat.Added, project.Used, limits.MaxProjects, project.Added,
                    messages.GetValueOrDefault(id), limits.MonthlyAiMessages, purchased.GetValueOrDefault(id));
            })
            .Where(row => filter.State is null || row.State == filter.State)
            .OrderBy(row => row.CompanyName, StringComparer.CurrentCultureIgnoreCase)
            .ThenBy(row => row.CompanyId)
            .ToList();
    }
}

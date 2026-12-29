using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Billing.Application;

public interface IBillingNoticeService
{
    /// <summary>Tells owners what needs their attention. Each notice goes out once. Returns how many went out.</summary>
    Task<int> SendDueAsync(CancellationToken ct = default);
}

/// <summary>
/// A plan that ends in 7, 3 or 1 days, a developer that must pay or is stopped, and a limit that is at 80% or 100%.
/// </summary>
public sealed class BillingNoticeService(
    BillingDbContext db,
    CompanyUsageReportService report,
    TenantContext tenant,
    IDateTimeProvider clock,
    ILogger<BillingNoticeService> logger) : IBillingNoticeService
{
    private const int NearPercent = 80;
    private const int EndedNoticeDays = 30;
    private static readonly int[] DaysBefore = [1, 3, 7];
    private const string Page = "/portal/billing";

    /// <param name="Also">Keys that count as sent together with this notice, so a smaller one does not follow it.</param>
    private sealed record Notice(string Key, string TitleEn, string TitleAr, string BodyEn, string BodyAr, params string[] Also);

    public async Task<int> SendDueAsync(CancellationToken ct = default)
    {
        using var bypass = tenant.BeginTemporarySystemBypass();
        var now = clock.UtcNow;
        var month = TenantAiUsage.MonthKeyOf(now);

        var rows = await report.RowsAsync(new CompanyUsageFilter(), ct);
        var planMessages = await db.TenantAiUsages.AsNoTracking()
            .Where(u => u.MonthKey == month)
            .ToDictionaryAsync(u => u.TenantId, u => u.UsedThisMonth, ct);
        var ended = await db.TenantSubscriptions.AsNoTracking()
            .Where(s => s.CurrentPeriodEndUtc <= now && s.CurrentPeriodEndUtc > now.AddDays(-EndedNoticeDays))
            .ToDictionaryAsync(s => s.TenantId, s => s.CurrentPeriodEndUtc, ct);
        var sent = (await db.SentNotices.AsNoTracking().Select(n => new { n.TenantId, n.Key }).ToListAsync(ct))
            .Select(n => (n.TenantId, n.Key))
            .ToHashSet();

        var count = 0;
        foreach (var row in rows)
        {
            DateTime? endedAt = ended.TryGetValue(row.CompanyId, out var end) ? end : null;
            foreach (var notice in NoticesOf(row, planMessages.GetValueOrDefault(row.CompanyId), endedAt, now, month))
            {
                if (sent.Contains((row.CompanyId, notice.Key)))
                {
                    continue;
                }

                try
                {
                    if (await SendAsync(row.CompanyId, notice, sent, now, ct))
                    {
                        count++;
                    }
                }
                catch (DbUpdateException ex)
                {
                    // One company must not stop the others. The next run tries again.
                    logger.LogWarning(ex, "The notice {NoticeKey} of company {CompanyId} was not saved.", notice.Key, row.CompanyId);
                }
            }
        }

        return count;
    }

    private async Task<bool> SendAsync(Guid companyId, Notice notice, HashSet<(Guid, string)> sent, DateTime now, CancellationToken ct)
    {
        var rows = notice.Also.Prepend(notice.Key)
            .Where(key => sent.Add((companyId, key)))
            .Select(key => SentNotice.Create(companyId, key, now))
            .ToList();
        db.SentNotices.AddRange(rows);
        db.AddOutboxEvent(new CompanyOwnerNoticeDomainEvent(
            Guid.CreateVersion7(), now, companyId, notice.TitleEn, notice.TitleAr, notice.BodyEn, notice.BodyAr, Page), companyId);
        try
        {
            await db.SaveChangesAsync(ct);
            return true;
        }
        catch (DbUpdateException)
        {
            db.ChangeTracker.Clear();
            if (!await db.SentNotices.AsNoTracking().AnyAsync(n => n.TenantId == companyId && n.Key == notice.Key, ct))
            {
                throw;
            }

            // Another run sent it a moment ago.
            return false;
        }
    }

    private static IEnumerable<Notice> NoticesOf(CompanyUsageRowDto row, int planMessages, DateTime? endedAt, DateTime now, int month)
    {
        static string Day(DateTime date) => date.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
        static string Stamp(DateTime date) => date.ToString("yyyyMMddHHmm", CultureInfo.InvariantCulture);

        if (row.State == CompanyPlanState.Paid && row.EndsAtUtc is { } ends)
        {
            var left = Math.Max(1, (int)Math.Ceiling((ends - now).TotalDays));
            var step = DaysBefore.FirstOrDefault(days => left <= days);
            if (step > 0)
            {
                yield return new Notice(
                    $"ends:{Stamp(ends)}:{step}",
                    "Your plan ends soon",
                    "باقتك قربت تخلص",
                    $"It ends on {Day(ends)} and does not renew by itself. Pay before that day.",
                    $"بتخلص يوم {Day(ends)} ومفيش تجديد تلقائي. ادفع قبل اليوم ده.");
            }
        }
        else if (row.State == CompanyPlanState.Trial && row.EndsAtUtc is { } trialEnd)
        {
            var left = Math.Max(1, (int)Math.Ceiling((trialEnd - now).TotalDays));
            var step = DaysBefore.FirstOrDefault(days => left <= days);
            if (step > 0)
            {
                yield return new Notice(
                    $"trial:{Stamp(trialEnd)}:{step}",
                    "Your free month ends soon",
                    "شهر التجربة قرب يخلص",
                    $"It ends on {Day(trialEnd)}. Choose a plan before that day.",
                    $"بيخلص يوم {Day(trialEnd)}. اختار باقة قبل اليوم ده.");
            }
        }
        else if (row.State == CompanyPlanState.Grace && row.EndsAtUtc is { } deadline)
        {
            yield return new Notice(
                $"grace:{Stamp(deadline)}",
                "Pay for a plan to keep working",
                "ادفع الباقة عشان تكمل شغل",
                $"You can keep working until {Day(deadline)}. After that nothing new can be added.",
                $"تقدر تكمل شغل لحد {Day(deadline)}. بعدها مش هتقدر تضيف حاجة جديدة.");
        }
        else if (row.State == CompanyPlanState.Stopped && row.EndsAtUtc is { } since)
        {
            yield return new Notice(
                $"stopped:{Stamp(since)}",
                "Your account is paused",
                "حسابك متوقف",
                "Nothing new can be added and the assistant does not reply. Everything starts again once you pay for a plan.",
                "مش هتقدر تضيف حاجة جديدة، والمساعد الذكي مش بيرد. كل حاجة بترجع أول ما تدفع الباقة.");
            yield break;
        }
        else if (row.State == CompanyPlanState.Free && endedAt is { } over)
        {
            yield return new Notice(
                $"ended:{Stamp(over)}",
                "Your plan ended",
                "باقتك خلصت",
                "You are on the free plan now. Your data stays. Pay to get the plan back.",
                "انت دلوقتي على الباقة المجانية، وبياناتك زي ما هي. ادفع عشان ترجع باقتك.");
        }

        var isDeveloper = row.CompanyType == CompanyType.Developer;
        var period = row.State is CompanyPlanState.Paid or CompanyPlanState.Trial && row.EndsAtUtc is { } until ? Stamp(until) : "free";
        var limits = new List<Notice?> { LimitOf("seats", "employees", "الموظفين", row.UsedSeats, row.MaxSeats, period) };
        if (isDeveloper)
        {
            limits.Add(LimitOf("projects", "projects", "المشروعات", row.UsedProjects, row.MaxProjects, period));
            // Extra messages take over when the plan's ones end, so nothing stops yet.
            if (row.PurchasedAiMessages == 0)
            {
                limits.Add(LimitOf("messages", "assistant messages of this month", "رسايل المساعد الشهر ده", planMessages, row.MonthlyAiMessages, $"{month}"));
            }
        }

        foreach (var limit in limits.OfType<Notice>())
        {
            yield return limit;
        }
    }

    private static Notice? LimitOf(string what, string nameEn, string nameAr, int used, int? max, string period)
    {
        if (max is not { } limit || limit <= 0 || used * 100L < limit * (long)NearPercent)
        {
            return null;
        }

        var near = $"near:{what}:{limit}:{period}";
        return used >= limit
            ? new Notice(
                $"full:{what}:{limit}:{period}",
                $"You reached the limit of {nameEn}",
                $"وصلت للحد الأقصى: {nameAr}",
                $"{used} of {limit}. Upgrade the plan to add more.",
                $"{used} من {limit}. كبّر الباقة عشان تضيف تاني.",
                near)
            : new Notice(
                near,
                $"You are close to the limit of {nameEn}",
                $"قربت من الحد الأقصى: {nameAr}",
                $"{used} of {limit} are used.",
                $"استخدمت {used} من {limit}.");
    }
}

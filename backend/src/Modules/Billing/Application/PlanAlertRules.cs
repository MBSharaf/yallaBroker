using System.Globalization;
using Platform.Modules.Billing.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Billing.Application;

/// <param name="Keys">The step that was reached and the smaller ones it makes pointless. The last one decides whether to send.</param>
public sealed record PlanAlertNotice(IReadOnlyList<string> Keys, string TitleEn, string TitleAr, string BodyEn, string BodyAr);

/// <summary>Which warnings a company should have by now: 80% and 100% of each limit, and 7, 3 and 1 days before a paid plan ends.</summary>
public static class PlanAlertRules
{
    private static readonly int[] LimitSteps = [80, 100];
    private static readonly int[] DaySteps = [7, 3, 1];

    public static IEnumerable<PlanAlertNotice> For(CompanyUsageRowDto row, DateTime now)
    {
        if (row.State == CompanyPlanState.Stopped)
        {
            yield break;
        }

        if (Reached("seats", row.UsedSeats, row.MaxSeats) is { } seats)
        {
            yield return seats.IsFull
                ? new(seats.Keys, "Your plan has no free seats", "مقاعد الموظفين في باقتك خلصت",
                    $"You use all {row.MaxSeats:N0} seats. Upgrade the plan or add a seat to invite more people.",
                    $"مستخدم كل المقاعد ({row.MaxSeats:N0}). رقّي باقتك أو زوّد مقعد عشان تضيف موظفين.")
                : new(seats.Keys, "Your seats are almost full", "مقاعد الموظفين قربت تخلص",
                    $"You use {row.UsedSeats:N0} of {row.MaxSeats:N0} seats.",
                    $"استخدمت {row.UsedSeats:N0} من {row.MaxSeats:N0} مقعد.");
        }

        if (Reached("projects", row.UsedProjects, row.MaxProjects) is { } projects)
        {
            yield return projects.IsFull
                ? new(projects.Keys, "You reached the projects limit of your plan", "وصلت لحد المشروعات في باقتك",
                    $"You use all {row.MaxProjects:N0} projects. Upgrade the plan to add more.",
                    $"مستخدم كل المشروعات ({row.MaxProjects:N0}). رقّي باقتك عشان تضيف مشروع جديد.")
                : new(projects.Keys, "You are close to the projects limit of your plan", "قربت توصل لحد المشروعات في باقتك",
                    $"You use {row.UsedProjects:N0} of {row.MaxProjects:N0} projects.",
                    $"استخدمت {row.UsedProjects:N0} من {row.MaxProjects:N0} مشروعات.");
        }

        // The allowance starts again each month, so its warnings do too.
        if (Reached($"messages:{TenantAiUsage.MonthKeyOf(now)}", row.AiMessages, row.MonthlyAiMessages) is { } messages)
        {
            var hasExtra = row.PurchasedAiMessages > 0;
            yield return messages.IsFull
                ? new(messages.Keys, "The assistant messages of this month are used up", "رسايل المساعد للشهر ده خلصت",
                    hasExtra
                        ? $"The assistant now uses your {row.PurchasedAiMessages:N0} extra messages."
                        : "The assistant does not reply until next month. Add messages or upgrade the plan.",
                    hasExtra
                        ? $"المساعد بيستخدم دلوقتي الرسايل الإضافية ({row.PurchasedAiMessages:N0})."
                        : "المساعد مش هيرد لحد أول الشهر الجاي. زوّد رسايل أو رقّي باقتك.")
                : new(messages.Keys, "The assistant messages are almost used up", "رسايل المساعد قربت تخلص",
                    $"You used {row.AiMessages:N0} of {row.MonthlyAiMessages:N0} messages this month.",
                    $"استخدمت {row.AiMessages:N0} من {row.MonthlyAiMessages:N0} رسالة الشهر ده.");
        }

        if (row is { State: CompanyPlanState.Paid, EndsAtUtc: { } endsAt } && Ending(endsAt, now) is { } ending)
        {
            yield return ending;
        }
    }

    /// <summary>The limit is part of the key, so a bigger plan or a new seat gets its own warnings.</summary>
    private static (IReadOnlyList<string> Keys, bool IsFull)? Reached(string limit, int used, int? max)
    {
        if (max is not > 0)
        {
            return null;
        }

        var steps = LimitSteps.Where(step => used * 100L >= max.Value * (long)step).ToList();
        return steps.Count == 0 ? null : (steps.Select(step => $"{limit}:{max}:{step}").ToList(), steps[^1] == 100);
    }

    /// <summary>The end is part of the key, so a renewed plan warns again before its new end.</summary>
    private static PlanAlertNotice? Ending(DateTime endsAt, DateTime now)
    {
        var left = endsAt - now;
        var steps = DaySteps.Where(days => left <= TimeSpan.FromDays(days)).ToList();
        if (left <= TimeSpan.Zero || steps.Count == 0)
        {
            return null;
        }

        var daysLeft = (int)Math.Ceiling(left.TotalDays);
        var (inEn, inAr) = daysLeft switch
        {
            1 => ("in 1 day", "بعد يوم"),
            2 => ("in 2 days", "بعد يومين"),
            _ => ($"in {daysLeft} days", $"بعد {daysLeft} أيام")
        };
        var date = endsAt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        return new(
            steps.Select(days => $"ends:{endsAt.ToString("yyyyMMddHHmm", CultureInfo.InvariantCulture)}:{days}").ToList(),
            $"Your plan ends {inEn}", $"باقتك هتخلص {inAr}",
            $"It ends on {date} and does not renew by itself. Pay before then so nothing stops.",
            $"بتخلص يوم {date}، ومفيش تجديد تلقائي. ادفع قبلها عشان مفيش حاجة تقف.");
    }
}

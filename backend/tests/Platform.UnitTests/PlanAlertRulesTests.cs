using Platform.Modules.Billing.Application;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Shouldly;

namespace Platform.UnitTests;

public sealed class PlanAlertRulesTests
{
    private static readonly DateTime Now = new(2026, 12, 26, 9, 0, 0, DateTimeKind.Utc);

    private static readonly CompanyUsageRowDto Quiet = new(
        Guid.CreateVersion7(), "Co", CompanyType.Developer, "DEV_GROWTH", "Growth", "نمو", CompanyPlanState.Paid, 22_000m, "EGP", Now.AddDays(20),
        UsedSeats: 3, MaxSeats: 30, AddedSeats: 0, UsedProjects: 1, MaxProjects: 6, AddedProjects: 0, AiMessages: 100, MonthlyAiMessages: 15_000, PurchasedAiMessages: 0);

    private static string? LastKey(CompanyUsageRowDto row) => PlanAlertRules.For(row, Now).SingleOrDefault()?.Keys[^1];

    [Theory]
    [InlineData(23, null)]
    [InlineData(24, "seats:30:80")]
    [InlineData(29, "seats:30:80")]
    [InlineData(30, "seats:30:100")]
    [InlineData(35, "seats:30:100")]
    public void Seats_WarnAt80And100Percent(int used, string? key) => LastKey(Quiet with { UsedSeats = used }).ShouldBe(key);

    [Fact]
    public void Limits_ThatAreUnlimited_NeverWarn()
        => PlanAlertRules.For(Quiet with { UsedSeats = 900, MaxSeats = null, UsedProjects = 90, MaxProjects = null }, Now).ShouldBeEmpty();

    [Fact]
    public void FullLimit_SkipsTheSmallerStep_InOneMessage()
        => PlanAlertRules.For(Quiet with { UsedProjects = 6 }, Now).ShouldHaveSingleItem().Keys.ShouldBe(["projects:6:80", "projects:6:100"]);

    [Fact]
    public void Messages_BelongToTheirMonth_AndNameTheExtraOnes()
    {
        LastKey(Quiet with { AiMessages = 12_000 }).ShouldBe("messages:202612:15000:80");
        PlanAlertRules.For(Quiet with { AiMessages = 15_000 }, Now).Single().BodyAr.ShouldContain("مش هيرد");
        PlanAlertRules.For(Quiet with { AiMessages = 15_000, PurchasedAiMessages = 400 }, Now).Single().BodyAr.ShouldContain("400");
    }

    [Theory]
    [InlineData(7.1, null, null)]
    [InlineData(7, "7", "باقتك هتخلص بعد 7 أيام")]
    [InlineData(3.5, "7", "باقتك هتخلص بعد 4 أيام")]
    [InlineData(3, "3", "باقتك هتخلص بعد 3 أيام")]
    [InlineData(1.5, "3", "باقتك هتخلص بعد يومين")]
    [InlineData(0.9, "1", "باقتك هتخلص بعد يوم")]
    [InlineData(-0.1, null, null)]
    public void PaidPlan_WarnsBeforeItsEnd(double days, string? step, string? title)
    {
        var notice = PlanAlertRules.For(Quiet with { EndsAtUtc = Now.AddDays(days) }, Now).SingleOrDefault();
        notice?.TitleAr.ShouldBe(title);
        notice?.Keys[^1].Split(':')[^1].ShouldBe(step);
        (notice is null).ShouldBe(step is null);
    }

    [Fact]
    public void StoppedAndUnpaidCompanies_GetNoEndWarning()
    {
        var ending = Quiet with { EndsAtUtc = Now.AddDays(1) };
        PlanAlertRules.For(ending with { State = CompanyPlanState.Grace }, Now).ShouldBeEmpty();
        PlanAlertRules.For(ending with { State = CompanyPlanState.Stopped, UsedSeats = 30 }, Now).ShouldBeEmpty();
    }
}

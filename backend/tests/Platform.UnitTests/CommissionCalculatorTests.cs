using Platform.Modules.Commissions.Application;
using Platform.Modules.Commissions.Domain;
using Shouldly;

namespace Platform.UnitTests;

public sealed class CommissionCalculatorTests
{
    [Fact]
    public void Evaluate_ShouldPreferMoreSpecificRuleAndLayerActiveTemporaryBonusWithExactDecimalMath()
    {
        var devId = Guid.CreateVersion7();
        var projectId = Guid.CreateVersion7();
        var brokVipId = Guid.CreateVersion7();
        var brokOtherId = Guid.CreateVersion7();
        var unitId = Guid.CreateVersion7();
        var now = new DateTime(2026, 12, 21, 12, 0, 0, DateTimeKind.Utc);

        var plan = CommissionPlan.Create(devId, "2026 Flagship Plan", null, projectId, "Palm Crest", "EGP", "10% down paid", now.AddDays(-10), now.AddDays(90));
        // Project baseline 2.5%
        plan.Rules.Add(CommissionRule.Create(devId, plan.Id, "Project Standard", CommissionRuleScope.Project,
            projectId, "Palm Crest", null, null, null, null, null, null, null,
            CommissionCalculationType.Percentage, 2.5m, null, false, null, null, null, null, priority: 10));
        // VIP Brokerage override 3.25%
        plan.Rules.Add(CommissionRule.Create(devId, plan.Id, "VIP Partner Rate", CommissionRuleScope.BrokerageCompany,
            projectId, "Palm Crest", brokVipId, "Nile Horizon", null, null, null, null, null,
            CommissionCalculationType.Percentage, 3.25m, null, false, null, null, null, null, priority: 10));
        // Active temporary booster (+0.5% + 10,000 fixed)
        plan.Rules.Add(CommissionRule.Create(devId, plan.Id, "December Closing Booster", CommissionRuleScope.Project,
            projectId, "Palm Crest", null, null, null, null, null, null, null,
            CommissionCalculationType.Percentage, null, null, isTemporaryOffer: true,
            bonusRatePercent: 0.5m, bonusFixedAmount: 10_000m,
            offerStartsAtUtc: now.AddDays(-5), offerEndsAtUtc: now.AddDays(5), priority: 20));

        // 1. VIP Brokerage gets 3.25% base + (0.5% + 10,000) bonus on 10,000,005.50 EGP
        var vipResult = CommissionCalculator.Evaluate([plan], new CommissionEvaluationInput(projectId, brokVipId, unitId, 1, 10_000_005.50m, now));
        vipResult.AppliedRatePercent.ShouldBe(3.25m);
        vipResult.BaseAmount.ShouldBe(325_000.18m); // 10,000,005.50 * 0.0325 = 325000.17875 -> 325000.18
        vipResult.BonusAmount.ShouldBe(60_000.03m); // 50,000.0275 -> 50000.03 + 10,000 = 60,000.03
        vipResult.TotalAmount.ShouldBe(385_000.21m);
        vipResult.TemporaryOfferApplied.ShouldBeTrue();

        // 2. Other Brokerage gets standard 2.5% + active booster; after offer expires, bonus drops to 0!
        var expiredResult = CommissionCalculator.Evaluate([plan], new CommissionEvaluationInput(projectId, brokOtherId, unitId, 1, 8_000_000m, now.AddDays(10)));
        expiredResult.AppliedRatePercent.ShouldBe(2.5m);
        expiredResult.BaseAmount.ShouldBe(200_000.00m);
        expiredResult.BonusAmount.ShouldBe(0m);
        expiredResult.TotalAmount.ShouldBe(200_000.00m);
        expiredResult.TemporaryOfferApplied.ShouldBeFalse();
    }

    [Fact]
    public void Evaluate_ShouldSupportFixedAmountAndUnitTypeAndDealValueTierRules()
    {
        var devId = Guid.CreateVersion7();
        var projectId = Guid.CreateVersion7();
        var brokId = Guid.CreateVersion7();
        var now = DateTime.UtcNow;

        var plan = CommissionPlan.Create(devId, "Commercial Fixed Plan", null, null, null, "EGP", null, null, null);
        // UnitType=2 (Villa) fixed 450,000
        plan.Rules.Add(CommissionRule.Create(devId, plan.Id, "Villa Fixed", CommissionRuleScope.UnitType,
            null, null, null, null, unitType: 2, null, null, null, null,
            CommissionCalculationType.FixedAmount, null, 450_000m, false, null, null, null, null, priority: 5));
        // DealValueTier >= 20M -> 4.0%
        plan.Rules.Add(CommissionRule.Create(devId, plan.Id, "Mega Deal Tier", CommissionRuleScope.DealValueTier,
            null, null, null, null, null, null, null, minDealValue: 20_000_000m, maxDealValue: null,
            CommissionCalculationType.Percentage, 4.0m, null, false, null, null, null, null, priority: 5));

        var villaRes = CommissionCalculator.Evaluate([plan], new CommissionEvaluationInput(projectId, brokId, null, UnitType: 2, DealValue: 18_000_000m, now));
        villaRes.CalculationType.ShouldBe(CommissionCalculationType.FixedAmount);
        villaRes.TotalAmount.ShouldBe(450_000.00m);

        var megaApartmentRes = CommissionCalculator.Evaluate([plan], new CommissionEvaluationInput(projectId, brokId, null, UnitType: 1, DealValue: 25_000_000m, now));
        megaApartmentRes.CalculationType.ShouldBe(CommissionCalculationType.Percentage);
        megaApartmentRes.TotalAmount.ShouldBe(1_000_000.00m);
    }

    [Fact]
    public void CommissionRecord_ShouldEnforcePartialToPaidReconciliationAndPreventOverpayment()
    {
        var now = DateTime.UtcNow;
        var rec = CommissionRecord.Create(
            "COM-20261221-TEST01", Guid.CreateVersion7(), "DEAL-01",
            Guid.CreateVersion7(), "Dev", Guid.CreateVersion7(), "Brok",
            Guid.CreateVersion7(), "Broker", Guid.CreateVersion7(), "Proj", null, null,
            null, null, null, "Standard 3%", 10_000_000m,
            CommissionCalculationType.Percentage, 3m, 300_000m, 0m, "EGP",
            CommissionStatus.Pending, isDisclosedToBrokerage: true, null, "Internal note", Guid.CreateVersion7(), now);

        // Cannot pay while Pending
        rec.CanRecordPayment(100_000m).ShouldBeFalse();

        rec.MarkApproved(Guid.CreateVersion7(), now);
        rec.Status.ShouldBe(CommissionStatus.Approved);
        rec.CanRecordPayment(300_000.01m).ShouldBeFalse(); // Overpayment rejected!

        rec.CanRecordPayment(120_000m).ShouldBeTrue();
        rec.ApplyPayment(120_000m, now);
        rec.Status.ShouldBe(CommissionStatus.PartiallyPaid);
        rec.PaidAmount.ShouldBe(120_000.00m);
        rec.RemainingAmount.ShouldBe(180_000.00m);

        // Cannot adjust total below already-paid amount
        rec.TryAdjustTerms(100_000m, 0m, 1m, true, null, null).ShouldBeFalse();

        // Final payment moves automatically to Paid
        rec.ApplyPayment(180_000m, now.AddDays(1));
        rec.Status.ShouldBe(CommissionStatus.Paid);
        rec.PaidAmount.ShouldBe(300_000.00m);
        rec.RemainingAmount.ShouldBe(0.00m);
        rec.PaidInFullAtUtc.ShouldNotBeNull();
    }

    [Fact]
    public void CsvSafe_ShouldNeutralizeFormulaInjectionPayloads()
    {
        CommissionRecordService.CsvSafe("=CMD|' /C calc'!A0").ShouldBe("\"'=CMD|' /C calc'!A0\"");
        CommissionRecordService.CsvSafe("+SUM(A1:A2)").ShouldBe("\"'+SUM(A1:A2)\"");
        CommissionRecordService.CsvSafe("-2+3").ShouldBe("\"'-2+3\"");
        CommissionRecordService.CsvSafe("@IMPORT").ShouldBe("\"'@IMPORT\"");
        CommissionRecordService.CsvSafe("Palm \"Crest\"").ShouldBe("\"Palm \"\"Crest\"\"\"");
    }
}

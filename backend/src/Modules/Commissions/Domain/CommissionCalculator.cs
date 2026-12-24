namespace Platform.Modules.Commissions.Domain;

public sealed record CommissionEvaluationInput(
    Guid ProjectId,
    Guid BrokerageTenantId,
    Guid? UnitId,
    byte? UnitType,
    decimal DealValue,
    DateTime EvaluatedAtUtc,
    decimal? UnitCommissionPercent = null);

public sealed record CommissionCalculationResult(
    Guid? MatchedPlanId,
    string? MatchedPlanName,
    Guid? MatchedBaseRuleId,
    Guid? MatchedOfferRuleId,
    CommissionCalculationType CalculationType,
    decimal? AppliedRatePercent,
    decimal BaseAmount,
    decimal BonusAmount,
    decimal TotalAmount,
    bool TemporaryOfferApplied,
    string RuleSummary);

/// <summary>
/// Pure deterministic DECIMAL(18,2) commission rule evaluator (PART 7.9 + FR-26).
/// Matches by specificity (SpecificUnit &gt; BrokerageCompany &gt; UnitType &gt; DealValueTier &gt; Project &gt; GlobalDefault)
/// and Priority, then layers any active Temporary Commission Offer bonus cleanly.
/// </summary>
public static class CommissionCalculator
{
    public static CommissionCalculationResult Evaluate(
        IReadOnlyList<CommissionPlan> plans,
        CommissionEvaluationInput input)
    {
        var activePlans = plans
            .Where(p => p.IsActive
                && (!p.EffectiveFromUtc.HasValue || p.EffectiveFromUtc.Value <= input.EvaluatedAtUtc)
                && (!p.EffectiveToUtc.HasValue || p.EffectiveToUtc.Value >= input.EvaluatedAtUtc)
                && (!p.ProjectId.HasValue || p.ProjectId.Value == input.ProjectId))
            .ToList();

        var candidatePairs = activePlans
            .SelectMany(p => p.Rules.Where(r => r.IsActive).Select(r => (Plan: p, Rule: r)))
            .Where(pair => MatchesCriteria(pair.Rule, input))
            .ToList();

        var baseCandidates = candidatePairs
            .Where(p => !p.Rule.IsTemporaryOffer)
            .OrderByDescending(p => p.Rule.Priority)
            .ThenByDescending(p => ScopeSpecificity(p.Rule.ScopeType))
            .ThenByDescending(p => p.Rule.BrokerageTenantId.HasValue ? 1 : 0)
            .ThenByDescending(p => p.Rule.UnitId.HasValue ? 1 : 0)
            .ToList();

        var offerCandidates = candidatePairs
            .Where(p => p.Rule.IsTemporaryOffer
                && (!p.Rule.OfferStartsAtUtc.HasValue || p.Rule.OfferStartsAtUtc.Value <= input.EvaluatedAtUtc)
                && (!p.Rule.OfferEndsAtUtc.HasValue || p.Rule.OfferEndsAtUtc.Value >= input.EvaluatedAtUtc))
            .OrderByDescending(p => p.Rule.Priority)
            .ThenByDescending(p => ScopeSpecificity(p.Rule.ScopeType))
            .ToList();

        var bestBase = baseCandidates.FirstOrDefault();
        var bestOffer = offerCandidates.FirstOrDefault();

        // The commission written on the unit itself counts as a rule for that unit with the normal priority.
        var unitRate = input.UnitCommissionPercent is { } percent
            && (bestBase.Rule is null || bestBase.Rule.Priority < 0 || (bestBase.Rule.Priority == 0 && bestBase.Rule.ScopeType != CommissionRuleScope.SpecificUnit))
                ? percent
                : (decimal?)null;
        if (unitRate is not null)
        {
            bestBase = default;
        }

        decimal baseAmount = 0m;
        decimal? appliedRate = null;
        var calcType = CommissionCalculationType.Percentage;

        if (unitRate is { } ownRate)
        {
            appliedRate = ownRate;
            baseAmount = CommissionRecord.RoundMoney(input.DealValue * (ownRate / 100m));
        }
        else if (bestBase.Rule is not null)
        {
            calcType = bestBase.Rule.CalculationType;
            if (bestBase.Rule.CalculationType == CommissionCalculationType.Percentage)
            {
                appliedRate = bestBase.Rule.RatePercent ?? 0m;
                baseAmount = CommissionRecord.RoundMoney(input.DealValue * (appliedRate.Value / 100m));
            }
            else
            {
                baseAmount = CommissionRecord.RoundMoney(bestBase.Rule.FixedAmount ?? 0m);
            }
        }

        decimal bonusAmount = 0m;
        var offerApplied = false;
        if (bestOffer.Rule is not null)
        {
            var percentBonus = bestOffer.Rule.BonusRatePercent.HasValue
                ? CommissionRecord.RoundMoney(input.DealValue * (bestOffer.Rule.BonusRatePercent.Value / 100m))
                : 0m;
            var fixedBonus = bestOffer.Rule.BonusFixedAmount.HasValue
                ? CommissionRecord.RoundMoney(bestOffer.Rule.BonusFixedAmount.Value)
                : 0m;

            // If temporary offer has no explicit bonus fields, fall back to its standard rate/fixed amount
            if (percentBonus == 0m && fixedBonus == 0m)
            {
                if (bestOffer.Rule.CalculationType == CommissionCalculationType.Percentage && bestOffer.Rule.RatePercent.HasValue)
                {
                    percentBonus = CommissionRecord.RoundMoney(input.DealValue * (bestOffer.Rule.RatePercent.Value / 100m));
                }
                else if (bestOffer.Rule.CalculationType == CommissionCalculationType.FixedAmount && bestOffer.Rule.FixedAmount.HasValue)
                {
                    fixedBonus = CommissionRecord.RoundMoney(bestOffer.Rule.FixedAmount.Value);
                }
            }

            bonusAmount = CommissionRecord.RoundMoney(percentBonus + fixedBonus);
            offerApplied = bonusAmount > 0m;
        }

        var total = CommissionRecord.RoundMoney(baseAmount + bonusAmount);
        var plan = bestBase.Plan ?? bestOffer.Plan;
        var summaryParts = new List<string>();
        if (unitRate is not null)
        {
            summaryParts.Add($"Unit commission ({unitRate:0.##}%)");
        }

        if (bestBase.Rule is not null)
        {
            summaryParts.Add(bestBase.Rule.CalculationType == CommissionCalculationType.Percentage
                ? $"{bestBase.Rule.Name} ({bestBase.Rule.RatePercent:0.##}%)"
                : $"{bestBase.Rule.Name} (Fixed {bestBase.Rule.FixedAmount:N2})");
        }
        if (offerApplied && bestOffer.Rule is not null)
        {
            summaryParts.Add($"Temp Offer: {bestOffer.Rule.Name} (+{bonusAmount:N2})");
        }

        var summary = summaryParts.Count > 0 ? string.Join(" + ", summaryParts) : "Manual / No matching rule";

        return new CommissionCalculationResult(
            plan?.Id,
            plan?.Name,
            bestBase.Rule?.Id,
            offerApplied ? bestOffer.Rule?.Id : null,
            calcType,
            appliedRate,
            baseAmount,
            bonusAmount,
            total,
            offerApplied,
            summary);
    }

    private static bool MatchesCriteria(CommissionRule rule, CommissionEvaluationInput input)
    {
        if (rule.ProjectId.HasValue && rule.ProjectId.Value != input.ProjectId) return false;
        if (rule.BrokerageTenantId.HasValue && rule.BrokerageTenantId.Value != input.BrokerageTenantId) return false;
        if (rule.UnitId.HasValue && (!input.UnitId.HasValue || rule.UnitId.Value != input.UnitId.Value)) return false;
        if (rule.UnitType.HasValue && (!input.UnitType.HasValue || rule.UnitType.Value != input.UnitType.Value)) return false;
        if (rule.MinDealValue.HasValue && input.DealValue < rule.MinDealValue.Value) return false;
        if (rule.MaxDealValue.HasValue && input.DealValue > rule.MaxDealValue.Value) return false;
        return true;
    }

    private static int ScopeSpecificity(CommissionRuleScope scope) => scope switch
    {
        CommissionRuleScope.SpecificUnit => 60,
        CommissionRuleScope.BrokerageCompany => 50,
        CommissionRuleScope.UnitType => 40,
        CommissionRuleScope.DealValueTier => 30,
        CommissionRuleScope.Project => 20,
        CommissionRuleScope.GlobalDefault => 10,
        _ => 0
    };
}

using Platform.Shared.Entities;

namespace Platform.Modules.Commissions.Domain;

/// <summary>
/// Developer-owned Commission Plan (PART 7.9 + DOC-08 com.CommissionPlans).
/// Strictly isolated to the owning Developer via SQL Server RLS (CompanyType = 1).
/// </summary>
public sealed class CommissionPlan : BaseEntity, ITenantOwned, IHasRowVersion
{
    public Guid TenantId { get; set; }
    public string Name { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public Guid? ProjectId { get; private set; }
    public string? ProjectName { get; private set; }
    public string CurrencyCode { get; private set; } = "EGP";
    public string? EligibilityTerms { get; private set; }
    public DateTime? EffectiveFromUtc { get; private set; }
    public DateTime? EffectiveToUtc { get; private set; }
    public bool IsActive { get; private set; } = true;
    public byte[] RowVersion { get; set; } = [];

    public List<CommissionRule> Rules { get; } = [];

    private CommissionPlan() { }

    public static CommissionPlan Create(
        Guid developerTenantId,
        string name,
        string? description,
        Guid? projectId,
        string? projectName,
        string? currencyCode,
        string? eligibilityTerms,
        DateTime? effectiveFromUtc,
        DateTime? effectiveToUtc,
        bool isActive = true)
    {
        var plan = new CommissionPlan { TenantId = developerTenantId };
        plan.Update(name, description, projectId, projectName, currencyCode, eligibilityTerms, effectiveFromUtc, effectiveToUtc, isActive);
        return plan;
    }

    public void Update(
        string name,
        string? description,
        Guid? projectId,
        string? projectName,
        string? currencyCode,
        string? eligibilityTerms,
        DateTime? effectiveFromUtc,
        DateTime? effectiveToUtc,
        bool isActive)
    {
        Name = TrimTo(name, 200);
        Description = TrimOptional(description, 1500);
        ProjectId = projectId;
        ProjectName = TrimOptional(projectName, 200);
        CurrencyCode = string.IsNullOrWhiteSpace(currencyCode) ? "EGP" : currencyCode.Trim().ToUpperInvariant()[..Math.Min(3, currencyCode.Trim().Length)];
        EligibilityTerms = TrimOptional(eligibilityTerms, 1500);
        EffectiveFromUtc = effectiveFromUtc;
        EffectiveToUtc = effectiveToUtc;
        IsActive = isActive;
    }

    private static string TrimTo(string value, int max)
    {
        var trimmed = value.Trim();
        return trimmed.Length <= max ? trimmed : trimmed[..max];
    }

    private static string? TrimOptional(string? value, int max)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var trimmed = value.Trim();
        return trimmed.Length <= max ? trimmed : trimmed[..max];
    }
}

/// <summary>
/// Developer-owned Commission Rule inside a CommissionPlan (PART 7.9 + DOC-08 com.CommissionRules).
/// Supports per-Project, per-Brokerage, per-Unit, per-UnitType, DealValue Tiers, Percentage, Fixed,
/// and Temporary Commission Bonus Offers with strict DECIMAL precision.
/// </summary>
public sealed class CommissionRule : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public Guid CommissionPlanId { get; private set; }
    public CommissionPlan? Plan { get; private set; }

    public string Name { get; private set; } = string.Empty;
    public CommissionRuleScope ScopeType { get; private set; } = CommissionRuleScope.GlobalDefault;

    public Guid? ProjectId { get; private set; }
    public string? ProjectName { get; private set; }
    public Guid? BrokerageTenantId { get; private set; }
    public string? BrokerageName { get; private set; }
    public byte? UnitType { get; private set; }
    public Guid? UnitId { get; private set; }
    public string? UnitCode { get; private set; }

    public decimal? MinDealValue { get; private set; }
    public decimal? MaxDealValue { get; private set; }

    public CommissionCalculationType CalculationType { get; private set; } = CommissionCalculationType.Percentage;
    public decimal? RatePercent { get; private set; }
    public decimal? FixedAmount { get; private set; }

    public bool IsTemporaryOffer { get; private set; }
    public decimal? BonusRatePercent { get; private set; }
    public decimal? BonusFixedAmount { get; private set; }
    public DateTime? OfferStartsAtUtc { get; private set; }
    public DateTime? OfferEndsAtUtc { get; private set; }

    public int Priority { get; private set; }
    public bool IsActive { get; private set; } = true;

    private CommissionRule() { }

    public static CommissionRule Create(
        Guid developerTenantId,
        Guid commissionPlanId,
        string name,
        CommissionRuleScope scopeType,
        Guid? projectId,
        string? projectName,
        Guid? brokerageTenantId,
        string? brokerageName,
        byte? unitType,
        Guid? unitId,
        string? unitCode,
        decimal? minDealValue,
        decimal? maxDealValue,
        CommissionCalculationType calculationType,
        decimal? ratePercent,
        decimal? fixedAmount,
        bool isTemporaryOffer,
        decimal? bonusRatePercent,
        decimal? bonusFixedAmount,
        DateTime? offerStartsAtUtc,
        DateTime? offerEndsAtUtc,
        int priority,
        bool isActive = true)
    {
        var rule = new CommissionRule
        {
            TenantId = developerTenantId,
            CommissionPlanId = commissionPlanId
        };
        rule.Update(
            name, scopeType, projectId, projectName, brokerageTenantId, brokerageName,
            unitType, unitId, unitCode, minDealValue, maxDealValue,
            calculationType, ratePercent, fixedAmount,
            isTemporaryOffer, bonusRatePercent, bonusFixedAmount, offerStartsAtUtc, offerEndsAtUtc,
            priority, isActive);
        return rule;
    }

    public void Update(
        string name,
        CommissionRuleScope scopeType,
        Guid? projectId,
        string? projectName,
        Guid? brokerageTenantId,
        string? brokerageName,
        byte? unitType,
        Guid? unitId,
        string? unitCode,
        decimal? minDealValue,
        decimal? maxDealValue,
        CommissionCalculationType calculationType,
        decimal? ratePercent,
        decimal? fixedAmount,
        bool isTemporaryOffer,
        decimal? bonusRatePercent,
        decimal? bonusFixedAmount,
        DateTime? offerStartsAtUtc,
        DateTime? offerEndsAtUtc,
        int priority,
        bool isActive)
    {
        var trimmed = name.Trim();
        Name = trimmed.Length <= 200 ? trimmed : trimmed[..200];
        ScopeType = scopeType;
        ProjectId = projectId;
        ProjectName = string.IsNullOrWhiteSpace(projectName) ? null : projectName.Trim()[..Math.Min(200, projectName.Trim().Length)];
        BrokerageTenantId = brokerageTenantId;
        BrokerageName = string.IsNullOrWhiteSpace(brokerageName) ? null : brokerageName.Trim()[..Math.Min(200, brokerageName.Trim().Length)];
        UnitType = unitType;
        UnitId = unitId;
        UnitCode = string.IsNullOrWhiteSpace(unitCode) ? null : unitCode.Trim()[..Math.Min(80, unitCode.Trim().Length)];
        MinDealValue = minDealValue;
        MaxDealValue = maxDealValue;
        CalculationType = calculationType;
        RatePercent = calculationType == CommissionCalculationType.Percentage ? ratePercent : null;
        FixedAmount = calculationType == CommissionCalculationType.FixedAmount ? fixedAmount : null;
        IsTemporaryOffer = isTemporaryOffer;
        BonusRatePercent = isTemporaryOffer ? bonusRatePercent : null;
        BonusFixedAmount = isTemporaryOffer ? bonusFixedAmount : null;
        OfferStartsAtUtc = isTemporaryOffer ? offerStartsAtUtc : null;
        OfferEndsAtUtc = isTemporaryOffer ? offerEndsAtUtc : null;
        Priority = priority;
        IsActive = isActive;
    }
}

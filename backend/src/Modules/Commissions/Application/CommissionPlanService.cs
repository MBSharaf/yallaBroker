using Microsoft.EntityFrameworkCore;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Commissions.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Commissions.Application;

public interface ICommissionPlanService
{
    Task<Result<IReadOnlyList<CommissionPlanDto>>> ListPlansAsync(CancellationToken ct = default);
    Task<Result<CommissionPlanDetailDto>> GetPlanAsync(Guid planId, CancellationToken ct = default);
    Task<Result<CommissionPlanDto>> CreatePlanAsync(CreateCommissionPlanRequest request, CancellationToken ct = default);
    Task<Result<CommissionPlanDto>> UpdatePlanAsync(Guid planId, UpdateCommissionPlanRequest request, CancellationToken ct = default);
    Task<Result> DeletePlanAsync(Guid planId, CancellationToken ct = default);
    Task<Result<CommissionRuleDto>> CreateRuleAsync(Guid planId, CreateCommissionRuleRequest request, CancellationToken ct = default);
    Task<Result<CommissionRuleDto>> UpdateRuleAsync(Guid ruleId, UpdateCommissionRuleRequest request, CancellationToken ct = default);
    Task<Result> DeleteRuleAsync(Guid ruleId, CancellationToken ct = default);
    Task<Result<CommissionCalculationPreviewDto>> PreviewForDealAsync(PreviewCommissionRequest request, CancellationToken ct = default);
}

/// <summary>
/// Developer-only Commission Plans &amp; Rules manager (FR-26 + BR-06).
/// Neither Brokerages nor Platform Admins can read or modify a Developer's private commission plans/rules.
/// </summary>
public sealed class CommissionPlanService(
    CommissionsDbContext db,
    ICatalogUnitLifecycleWriter catalogWriter,
    ICrmDealCommissionReader dealReader,
    ICompanyDirectory companies,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : ICommissionPlanService
{
    public async Task<Result<IReadOnlyList<CommissionPlanDto>>> ListPlansAsync(CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Commission plans belong exclusively to the developer company.");
        }

        var items = await db.CommissionPlans.AsNoTracking()
            .Where(p => p.TenantId == tenantId)
            .OrderByDescending(p => p.IsActive)
            .ThenByDescending(p => p.CreatedAtUtc)
            .Select(p => new CommissionPlanDto(
                p.Id,
                p.Name,
                p.Description,
                p.ProjectId,
                p.ProjectName,
                p.CurrencyCode,
                p.EligibilityTerms,
                p.EffectiveFromUtc,
                p.EffectiveToUtc,
                p.IsActive,
                p.Rules.Count(r => !r.IsDeleted),
                p.CreatedAtUtc,
                p.RowVersion))
            .ToListAsync(ct);

        return Result<IReadOnlyList<CommissionPlanDto>>.Success(items);
    }

    public async Task<Result<CommissionPlanDetailDto>> GetPlanAsync(Guid planId, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Commission plans belong exclusively to the developer company.");
        }

        var plan = await db.CommissionPlans.AsNoTracking()
            .Where(p => p.Id == planId && p.TenantId == tenantId)
            .Select(p => new CommissionPlanDto(
                p.Id,
                p.Name,
                p.Description,
                p.ProjectId,
                p.ProjectName,
                p.CurrencyCode,
                p.EligibilityTerms,
                p.EffectiveFromUtc,
                p.EffectiveToUtc,
                p.IsActive,
                p.Rules.Count(r => !r.IsDeleted),
                p.CreatedAtUtc,
                p.RowVersion))
            .FirstOrDefaultAsync(ct);

        if (plan is null) return Error.NotFound("COMMISSION_PLAN_NOT_FOUND", "Commission plan not found.");

        var rules = await db.CommissionRules.AsNoTracking()
            .Where(r => r.CommissionPlanId == planId && r.TenantId == tenantId)
            .OrderByDescending(r => r.IsActive)
            .ThenByDescending(r => r.Priority)
            .ThenBy(r => r.Name)
            .Select(r => new CommissionRuleDto(
                r.Id,
                r.CommissionPlanId,
                r.Name,
                r.ScopeType,
                r.ProjectId,
                r.ProjectName,
                r.BrokerageTenantId,
                r.BrokerageName,
                r.UnitType,
                r.UnitId,
                r.UnitCode,
                r.MinDealValue,
                r.MaxDealValue,
                r.CalculationType,
                r.RatePercent,
                r.FixedAmount,
                r.IsTemporaryOffer,
                r.BonusRatePercent,
                r.BonusFixedAmount,
                r.OfferStartsAtUtc,
                r.OfferEndsAtUtc,
                r.Priority,
                r.IsActive))
            .ToListAsync(ct);

        return new CommissionPlanDetailDto(plan, rules);
    }

    public async Task<Result<CommissionPlanDto>> CreatePlanAsync(CreateCommissionPlanRequest request, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can create commission plans.");
        }

        string? projectName = null;
        if (request.ProjectId.HasValue)
        {
            var proj = await catalogWriter.GetDeveloperProjectAsync(tenantId, request.ProjectId.Value, ct);
            if (proj.IsFailure) return proj.Error;
            projectName = proj.Value!.ProjectName;
        }

        var plan = CommissionPlan.Create(
            tenantId,
            request.Name,
            request.Description,
            request.ProjectId,
            projectName,
            request.CurrencyCode,
            request.EligibilityTerms,
            request.EffectiveFromUtc,
            request.EffectiveToUtc,
            request.IsActive);

        db.CommissionPlans.Add(plan);
        db.AddAuditEntry(clock, new AuditEntry(
            "COMMISSION_PLAN_CREATED",
            nameof(CommissionPlan),
            plan.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { plan.Name, plan.ProjectId, plan.CurrencyCode, plan.IsActive })));

        await db.SaveChangesAsync(ct);

        return MapPlan(plan, 0);
    }

    public async Task<Result<CommissionPlanDto>> UpdatePlanAsync(Guid planId, UpdateCommissionPlanRequest request, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can update commission plans.");
        }

        var plan = await db.CommissionPlans
            .FirstOrDefaultAsync(p => p.Id == planId && p.TenantId == tenantId, ct);
        if (plan is null) return Error.NotFound("COMMISSION_PLAN_NOT_FOUND", "Commission plan not found.");

        if (request.RowVersion is { Length: > 0 } && !plan.RowVersion.AsSpan().SequenceEqual(request.RowVersion))
        {
            return Error.Conflict("COMMISSION_CONCURRENCY_CONFLICT", "This commission plan was modified by a colleague.");
        }

        string? projectName = null;
        if (request.ProjectId.HasValue)
        {
            var proj = await catalogWriter.GetDeveloperProjectAsync(tenantId, request.ProjectId.Value, ct);
            if (proj.IsFailure) return proj.Error;
            projectName = proj.Value!.ProjectName;
        }

        var prev = new { plan.Name, plan.ProjectId, plan.IsActive };
        plan.Update(
            request.Name,
            request.Description,
            request.ProjectId,
            projectName,
            request.CurrencyCode,
            request.EligibilityTerms,
            request.EffectiveFromUtc,
            request.EffectiveToUtc,
            request.IsActive);

        db.AddAuditEntry(clock, new AuditEntry(
            "COMMISSION_PLAN_UPDATED",
            nameof(CommissionPlan),
            plan.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(prev),
            NewValuesJson: AuditJson.Serialize(new { plan.Name, plan.ProjectId, plan.IsActive })));

        await db.SaveChangesAsync(ct);

        var rulesCount = await db.CommissionRules.AsNoTracking()
            .CountAsync(r => r.CommissionPlanId == plan.Id && r.TenantId == tenantId, ct);
        return MapPlan(plan, rulesCount);
    }

    public async Task<Result> DeletePlanAsync(Guid planId, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId))
        {
            return Result.Failure(Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can delete commission plans."));
        }

        var plan = await db.CommissionPlans.FirstOrDefaultAsync(p => p.Id == planId && p.TenantId == tenantId, ct);
        if (plan is null) return Result.Failure(Error.NotFound("COMMISSION_PLAN_NOT_FOUND", "Commission plan not found."));

        db.CommissionPlans.Remove(plan);
        db.AddAuditEntry(clock, new AuditEntry(
            "COMMISSION_PLAN_DELETED",
            nameof(CommissionPlan),
            plan.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { plan.Name })));

        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<CommissionRuleDto>> CreateRuleAsync(Guid planId, CreateCommissionRuleRequest request, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can create commission rules.");
        }

        var plan = await db.CommissionPlans.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == planId && p.TenantId == tenantId, ct);
        if (plan is null) return Error.NotFound("COMMISSION_PLAN_NOT_FOUND", "Commission plan not found.");

        var resolved = await ResolveRuleReferencesAsync(tenantId, request.ProjectId ?? plan.ProjectId, request.BrokerageTenantId, request.UnitId, ct);
        if (resolved.IsFailure) return resolved.Error;

        var rule = CommissionRule.Create(
            tenantId,
            planId,
            request.Name,
            request.ScopeType,
            resolved.Value!.ProjectId,
            resolved.Value.ProjectName,
            resolved.Value.BrokerageId,
            resolved.Value.BrokerageName,
            request.UnitType,
            resolved.Value.UnitId,
            resolved.Value.UnitCode,
            request.MinDealValue,
            request.MaxDealValue,
            request.CalculationType,
            request.RatePercent,
            request.FixedAmount,
            request.IsTemporaryOffer,
            request.BonusRatePercent,
            request.BonusFixedAmount,
            request.OfferStartsAtUtc,
            request.OfferEndsAtUtc,
            request.Priority,
            request.IsActive);

        db.CommissionRules.Add(rule);
        db.AddAuditEntry(clock, new AuditEntry(
            "COMMISSION_RULE_CREATED",
            nameof(CommissionRule),
            rule.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { rule.Name, rule.ScopeType, rule.CalculationType, rule.RatePercent, rule.FixedAmount, rule.IsTemporaryOffer })));

        await db.SaveChangesAsync(ct);
        return MapRule(rule);
    }

    public async Task<Result<CommissionRuleDto>> UpdateRuleAsync(Guid ruleId, UpdateCommissionRuleRequest request, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can update commission rules.");
        }

        var rule = await db.CommissionRules.FirstOrDefaultAsync(r => r.Id == ruleId && r.TenantId == tenantId, ct);
        if (rule is null) return Error.NotFound("COMMISSION_RULE_NOT_FOUND", "Commission rule not found.");

        var resolved = await ResolveRuleReferencesAsync(tenantId, request.ProjectId, request.BrokerageTenantId, request.UnitId, ct);
        if (resolved.IsFailure) return resolved.Error;

        rule.Update(
            request.Name,
            request.ScopeType,
            resolved.Value!.ProjectId,
            resolved.Value.ProjectName,
            resolved.Value.BrokerageId,
            resolved.Value.BrokerageName,
            request.UnitType,
            resolved.Value.UnitId,
            resolved.Value.UnitCode,
            request.MinDealValue,
            request.MaxDealValue,
            request.CalculationType,
            request.RatePercent,
            request.FixedAmount,
            request.IsTemporaryOffer,
            request.BonusRatePercent,
            request.BonusFixedAmount,
            request.OfferStartsAtUtc,
            request.OfferEndsAtUtc,
            request.Priority,
            request.IsActive);

        db.AddAuditEntry(clock, new AuditEntry(
            "COMMISSION_RULE_UPDATED",
            nameof(CommissionRule),
            rule.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { rule.Name, rule.ScopeType, rule.RatePercent, rule.FixedAmount, rule.IsActive })));

        await db.SaveChangesAsync(ct);
        return MapRule(rule);
    }

    public async Task<Result> DeleteRuleAsync(Guid ruleId, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId))
        {
            return Result.Failure(Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can delete commission rules."));
        }

        var rule = await db.CommissionRules.FirstOrDefaultAsync(r => r.Id == ruleId && r.TenantId == tenantId, ct);
        if (rule is null) return Result.Failure(Error.NotFound("COMMISSION_RULE_NOT_FOUND", "Commission rule not found."));

        db.CommissionRules.Remove(rule);
        db.AddAuditEntry(clock, new AuditEntry("COMMISSION_RULE_DELETED", nameof(CommissionRule), rule.Id.ToString()));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<CommissionCalculationPreviewDto>> PreviewForDealAsync(PreviewCommissionRequest request, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can preview commission calculations.");
        }

        var dealRes = await dealReader.GetDeveloperDealSnapshotAsync(tenantId, request.DealId, ct);
        if (dealRes.IsFailure) return dealRes.Error;
        var deal = dealRes.Value!;

        var evaluatedAt = request.EvaluatedAtUtc ?? clock.UtcNow;
        var calc = await EvaluateForDealSnapshotAsync(tenantId, deal, evaluatedAt, ct);

        return new CommissionCalculationPreviewDto(
            deal.DealId,
            deal.DealReference,
            deal.ProjectName,
            deal.UnitCode,
            deal.BrokerageName,
            deal.DealValue,
            deal.CurrencyCode,
            calc.MatchedPlanId,
            calc.MatchedPlanName,
            calc.MatchedBaseRuleId,
            calc.MatchedOfferRuleId,
            calc.CalculationType,
            calc.AppliedRatePercent,
            calc.BaseAmount,
            calc.BonusAmount,
            calc.TotalAmount,
            calc.TemporaryOfferApplied,
            calc.RuleSummary);
    }

    internal async Task<CommissionCalculationResult> EvaluateForDealSnapshotAsync(
        Guid developerTenantId,
        CommissionDealSnapshot deal,
        DateTime evaluatedAtUtc,
        CancellationToken ct)
    {
        var plans = await db.CommissionPlans.AsNoTracking()
            .Include(p => p.Rules)
            .Where(p => p.TenantId == developerTenantId && p.IsActive)
            .ToListAsync(ct);

        return CommissionCalculator.Evaluate(plans, new CommissionEvaluationInput(
            deal.ProjectId,
            deal.BrokerageTenantId,
            deal.UnitId,
            deal.UnitType,
            deal.DealValue,
            evaluatedAtUtc,
            deal.UnitCommissionPercent));
    }

    private sealed record ResolvedRuleRefs(
        Guid? ProjectId, string? ProjectName,
        Guid? BrokerageId, string? BrokerageName,
        Guid? UnitId, string? UnitCode);

    private async Task<Result<ResolvedRuleRefs>> ResolveRuleReferencesAsync(
        Guid developerTenantId,
        Guid? projectId,
        Guid? brokerageTenantId,
        Guid? unitId,
        CancellationToken ct)
    {
        string? projectName = null;
        if (projectId.HasValue)
        {
            var proj = await catalogWriter.GetDeveloperProjectAsync(developerTenantId, projectId.Value, ct);
            if (proj.IsFailure) return proj.Error;
            projectName = proj.Value!.ProjectName;
        }

        string? unitCode = null;
        if (unitId.HasValue)
        {
            var unit = await catalogWriter.GetDeveloperUnitAsync(developerTenantId, unitId.Value, ct);
            if (unit.IsFailure) return unit.Error;
            unitCode = unit.Value!.UnitCode;
            projectId ??= unit.Value.ProjectId;
            projectName ??= unit.Value.ProjectName;
        }

        string? brokerageName = null;
        if (brokerageTenantId.HasValue)
        {
            brokerageName = await companies.GetNameAsync(brokerageTenantId.Value, ct);
            if (brokerageName is null)
            {
                return Error.NotFound("BROKERAGE_NOT_FOUND", "Specified brokerage company was not found.");
            }
        }

        return new ResolvedRuleRefs(projectId, projectName, brokerageTenantId, brokerageName, unitId, unitCode);
    }

    private bool TryGetDeveloperCaller(out Guid tenantId)
    {
        tenantId = Guid.Empty;
        if (tenantContext.ActorType != ActorType.CompanyEmployee
            || tenantContext.CompanyType != CompanyType.Developer
            || !tenantContext.TenantId.HasValue
            || !tenantContext.UserId.HasValue)
        {
            return false;
        }

        tenantId = tenantContext.TenantId.Value;
        return true;
    }

    private static CommissionPlanDto MapPlan(CommissionPlan p, int rulesCount) => new(
        p.Id, p.Name, p.Description, p.ProjectId, p.ProjectName, p.CurrencyCode,
        p.EligibilityTerms, p.EffectiveFromUtc, p.EffectiveToUtc, p.IsActive,
        rulesCount, p.CreatedAtUtc, p.RowVersion);

    private static CommissionRuleDto MapRule(CommissionRule r) => new(
        r.Id, r.CommissionPlanId, r.Name, r.ScopeType, r.ProjectId, r.ProjectName,
        r.BrokerageTenantId, r.BrokerageName, r.UnitType, r.UnitId, r.UnitCode,
        r.MinDealValue, r.MaxDealValue, r.CalculationType, r.RatePercent, r.FixedAmount,
        r.IsTemporaryOffer, r.BonusRatePercent, r.BonusFixedAmount, r.OfferStartsAtUtc,
        r.OfferEndsAtUtc, r.Priority, r.IsActive);
}

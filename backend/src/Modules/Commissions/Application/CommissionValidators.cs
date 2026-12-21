using FluentValidation;
using Platform.Modules.Commissions.Domain;

namespace Platform.Modules.Commissions.Application;

public sealed class CreateCommissionPlanRequestValidator : AbstractValidator<CreateCommissionPlanRequest>
{
    public CreateCommissionPlanRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Description).MaximumLength(1500);
        RuleFor(x => x.EligibilityTerms).MaximumLength(1500);
        RuleFor(x => x.CurrencyCode).MaximumLength(10);
        RuleFor(x => x)
            .Must(x => !x.EffectiveFromUtc.HasValue || !x.EffectiveToUtc.HasValue || x.EffectiveToUtc >= x.EffectiveFromUtc)
            .WithMessage("EffectiveToUtc must be greater than or equal to EffectiveFromUtc.");
    }
}

public sealed class UpdateCommissionPlanRequestValidator : AbstractValidator<UpdateCommissionPlanRequest>
{
    public UpdateCommissionPlanRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Description).MaximumLength(1500);
        RuleFor(x => x.EligibilityTerms).MaximumLength(1500);
        RuleFor(x => x.CurrencyCode).MaximumLength(10);
        RuleFor(x => x)
            .Must(x => !x.EffectiveFromUtc.HasValue || !x.EffectiveToUtc.HasValue || x.EffectiveToUtc >= x.EffectiveFromUtc)
            .WithMessage("EffectiveToUtc must be greater than or equal to EffectiveFromUtc.");
    }
}

public sealed class CreateCommissionRuleRequestValidator : AbstractValidator<CreateCommissionRuleRequest>
{
    public CreateCommissionRuleRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.ScopeType).IsInEnum();
        RuleFor(x => x.CalculationType).IsInEnum();
        RuleFor(x => x.RatePercent).InclusiveBetween(0m, 100m).When(x => x.RatePercent.HasValue);
        RuleFor(x => x.FixedAmount).GreaterThanOrEqualTo(0m).When(x => x.FixedAmount.HasValue);
        RuleFor(x => x.BonusRatePercent).InclusiveBetween(0m, 100m).When(x => x.BonusRatePercent.HasValue);
        RuleFor(x => x.BonusFixedAmount).GreaterThanOrEqualTo(0m).When(x => x.BonusFixedAmount.HasValue);
        RuleFor(x => x.MinDealValue).GreaterThanOrEqualTo(0m).When(x => x.MinDealValue.HasValue);
        RuleFor(x => x.MaxDealValue).GreaterThanOrEqualTo(0m).When(x => x.MaxDealValue.HasValue);
        RuleFor(x => x)
            .Must(x => !x.MinDealValue.HasValue || !x.MaxDealValue.HasValue || x.MaxDealValue >= x.MinDealValue)
            .WithMessage("MaxDealValue must be greater than or equal to MinDealValue.");
        RuleFor(x => x)
            .Must(x => !x.OfferStartsAtUtc.HasValue || !x.OfferEndsAtUtc.HasValue || x.OfferEndsAtUtc >= x.OfferStartsAtUtc)
            .WithMessage("OfferEndsAtUtc must be greater than or equal to OfferStartsAtUtc.");
        RuleFor(x => x)
            .Must(x => x.IsTemporaryOffer
                || (x.CalculationType == CommissionCalculationType.Percentage && x.RatePercent.HasValue)
                || (x.CalculationType == CommissionCalculationType.FixedAmount && x.FixedAmount.HasValue))
            .WithMessage("Provide RatePercent for Percentage rules or FixedAmount for FixedAmount rules.");
    }
}

public sealed class UpdateCommissionRuleRequestValidator : AbstractValidator<UpdateCommissionRuleRequest>
{
    public UpdateCommissionRuleRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(200);
        RuleFor(x => x.ScopeType).IsInEnum();
        RuleFor(x => x.CalculationType).IsInEnum();
        RuleFor(x => x.RatePercent).InclusiveBetween(0m, 100m).When(x => x.RatePercent.HasValue);
        RuleFor(x => x.FixedAmount).GreaterThanOrEqualTo(0m).When(x => x.FixedAmount.HasValue);
        RuleFor(x => x.BonusRatePercent).InclusiveBetween(0m, 100m).When(x => x.BonusRatePercent.HasValue);
        RuleFor(x => x.BonusFixedAmount).GreaterThanOrEqualTo(0m).When(x => x.BonusFixedAmount.HasValue);
        RuleFor(x => x.MinDealValue).GreaterThanOrEqualTo(0m).When(x => x.MinDealValue.HasValue);
        RuleFor(x => x.MaxDealValue).GreaterThanOrEqualTo(0m).When(x => x.MaxDealValue.HasValue);
        RuleFor(x => x)
            .Must(x => !x.MinDealValue.HasValue || !x.MaxDealValue.HasValue || x.MaxDealValue >= x.MinDealValue)
            .WithMessage("MaxDealValue must be greater than or equal to MinDealValue.");
        RuleFor(x => x)
            .Must(x => !x.OfferStartsAtUtc.HasValue || !x.OfferEndsAtUtc.HasValue || x.OfferEndsAtUtc >= x.OfferStartsAtUtc)
            .WithMessage("OfferEndsAtUtc must be greater than or equal to OfferStartsAtUtc.");
    }
}

public sealed class PreviewCommissionRequestValidator : AbstractValidator<PreviewCommissionRequest>
{
    public PreviewCommissionRequestValidator()
    {
        RuleFor(x => x.DealId).NotEmpty();
    }
}

public sealed class CreateCommissionRecordRequestValidator : AbstractValidator<CreateCommissionRecordRequest>
{
    public CreateCommissionRecordRequestValidator()
    {
        RuleFor(x => x.DealId).NotEmpty();
        RuleFor(x => x.OverrideRatePercent).InclusiveBetween(0m, 100m).When(x => x.OverrideRatePercent.HasValue);
        RuleFor(x => x.OverrideBaseAmount).GreaterThanOrEqualTo(0m).When(x => x.OverrideBaseAmount.HasValue);
        RuleFor(x => x.OverrideBonusAmount).GreaterThanOrEqualTo(0m).When(x => x.OverrideBonusAmount.HasValue);
        RuleFor(x => x.InitialStatus)
            .Must(s => s is CommissionStatus.Pending or CommissionStatus.Eligible or CommissionStatus.Approved)
            .WithMessage("Initial commission status must be Pending, Eligible, or Approved.");
        RuleFor(x => x.EligibilityNotes).MaximumLength(1500);
        RuleFor(x => x.InternalFinanceNotes).MaximumLength(2000);
    }
}

public sealed class UpdateCommissionRecordRequestValidator : AbstractValidator<UpdateCommissionRecordRequest>
{
    public UpdateCommissionRecordRequestValidator()
    {
        RuleFor(x => x.BaseCommissionAmount).GreaterThanOrEqualTo(0m);
        RuleFor(x => x.BonusAmount).GreaterThanOrEqualTo(0m);
        RuleFor(x => x.AppliedRatePercent).InclusiveBetween(0m, 100m).When(x => x.AppliedRatePercent.HasValue);
        RuleFor(x => x.EligibilityNotes).MaximumLength(1500);
        RuleFor(x => x.InternalFinanceNotes).MaximumLength(2000);
    }
}

public sealed class TransitionCommissionStatusRequestValidator : AbstractValidator<TransitionCommissionStatusRequest>
{
    public TransitionCommissionStatusRequestValidator()
    {
        RuleFor(x => x.TargetStatus)
            .Must(s => s is CommissionStatus.Eligible or CommissionStatus.Approved or CommissionStatus.Cancelled)
            .WithMessage("Target status must be Eligible, Approved, or Cancelled. Paid statuses update automatically via payments.");
        RuleFor(x => x.Reason)
            .NotEmpty()
            .MaximumLength(1000)
            .When(x => x.TargetStatus == CommissionStatus.Cancelled);
    }
}

public sealed class RecordCommissionPaymentRequestValidator : AbstractValidator<RecordCommissionPaymentRequest>
{
    public RecordCommissionPaymentRequestValidator()
    {
        RuleFor(x => x.Amount).GreaterThan(0m);
        RuleFor(x => x.PaymentMethod).IsInEnum();
        RuleFor(x => x.ReferenceNumber).NotEmpty().MaximumLength(120);
        RuleFor(x => x.SharedNote).MaximumLength(1000);
        RuleFor(x => x.InternalFinanceNote).MaximumLength(1500);
    }
}

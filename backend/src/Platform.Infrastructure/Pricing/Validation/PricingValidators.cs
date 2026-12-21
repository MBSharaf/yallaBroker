using FluentValidation;
using Platform.Shared.Pricing;

namespace Platform.Infrastructure.Pricing.Validation;

public sealed class UpsertPlanPriceRequestValidator : AbstractValidator<UpsertPlanPriceRequest>
{
    private const decimal MaxPriceAmount = 10_000_000m;

    public UpsertPlanPriceRequestValidator()
    {
        RuleFor(x => x.Currency)
            .NotEmpty()
            .Length(PricingConstants.CurrencyMaxLength)
            .Matches("^[A-Za-z]{3}$")
            .WithMessage("Currency must be a valid 3-letter ISO-4217 code (e.g. EGP, SAR, AED, USD).");

        RuleFor(x => x.Amount)
            .GreaterThanOrEqualTo(0m)
            .LessThanOrEqualTo(MaxPriceAmount);

        RuleFor(x => x.RegularAmount)
            .GreaterThanOrEqualTo(x => x.Amount)
            .LessThanOrEqualTo(MaxPriceAmount)
            .When(x => x.RegularAmount.HasValue)
            .WithMessage("RegularAmount must be greater than or equal to Amount.");
    }
}

public sealed class CheckoutQuoteRequestValidator : AbstractValidator<CheckoutQuoteRequest>
{
    public CheckoutQuoteRequestValidator()
    {
        RuleFor(x => x.PlanCode)
            .NotEmpty()
            .MaximumLength(PricingConstants.PlanCodeMaxLength);

        RuleFor(x => x.PaymentBillingCountryCode)
            .Must(code => CountryCodeNormalizer.TryNormalize(code, allowDefault: false) is not null)
            .When(x => !string.IsNullOrWhiteSpace(x.PaymentBillingCountryCode))
            .WithMessage("PaymentBillingCountryCode must be a valid 2-letter ISO country code.");
    }
}

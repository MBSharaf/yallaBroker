using Platform.Shared.Entities;
using Platform.Shared.Pricing;

namespace Platform.Infrastructure.Pricing.Domain;

public sealed class PlanPrice : IHasRowVersion
{
    public Guid Id { get; private set; }
    public Guid PlanId { get; private set; }
    public SubscriptionPlan Plan { get; private set; } = null!;
    public string CountryCode { get; private set; } = PricingConstants.DefaultCountryCode;
    public string Currency { get; private set; } = PricingConstants.DefaultCurrency;
    public decimal Amount { get; private set; }
    public decimal? RegularAmount { get; private set; }
    public bool IsActive { get; private set; } = true;
    public DateTime CreatedAtUtc { get; private set; }
    public DateTime UpdatedAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private PlanPrice() { }

    public static PlanPrice Create(
        Guid planId,
        string countryCode,
        string currency,
        decimal amount,
        decimal? regularAmount,
        bool isActive,
        DateTime utcNow)
    {
        var normalizedCountry = CountryCodeNormalizer.TryNormalize(countryCode, allowDefault: true)
            ?? throw new ArgumentException("CountryCode must be a 2-letter ISO code or DEFAULT.", nameof(countryCode));
        var normalizedCurrency = NormalizeCurrency(currency);
        ValidateAmounts(amount, regularAmount);

        return new PlanPrice
        {
            Id = Guid.CreateVersion7(),
            PlanId = planId,
            CountryCode = normalizedCountry,
            Currency = normalizedCurrency,
            Amount = amount,
            RegularAmount = regularAmount,
            IsActive = isActive,
            CreatedAtUtc = utcNow,
            UpdatedAtUtc = utcNow
        };
    }

    public void Update(string currency, decimal amount, decimal? regularAmount, bool isActive, DateTime utcNow)
    {
        var normalizedCurrency = NormalizeCurrency(currency);
        ValidateAmounts(amount, regularAmount);

        Currency = normalizedCurrency;
        Amount = amount;
        RegularAmount = regularAmount;
        IsActive = isActive;
        UpdatedAtUtc = utcNow;
    }

    private static string NormalizeCurrency(string currency)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(currency);
        var normalized = currency.Trim().ToUpperInvariant();
        if (normalized.Length != PricingConstants.CurrencyMaxLength || !normalized.All(char.IsAsciiLetter))
        {
            throw new ArgumentException("Currency must be a 3-letter ISO-4217 code.", nameof(currency));
        }

        return normalized;
    }

    private static void ValidateAmounts(decimal amount, decimal? regularAmount)
    {
        if (amount < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(amount), "Amount cannot be negative.");
        }

        if (regularAmount.HasValue && regularAmount.Value < amount)
        {
            throw new ArgumentOutOfRangeException(nameof(regularAmount), "RegularAmount cannot be less than Amount.");
        }
    }
}

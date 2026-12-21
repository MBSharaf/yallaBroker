using Platform.Shared.Abstractions;
using Platform.Shared.Entities;

namespace Platform.Infrastructure.Pricing.Domain;

public sealed class SubscriptionPlan : IHasRowVersion
{
    public Guid Id { get; private set; }
    public string Code { get; private set; } = string.Empty;
    public CompanyType Audience { get; private set; }
    public string DisplayNameEn { get; private set; } = string.Empty;
    public string DisplayNameAr { get; private set; } = string.Empty;
    public bool StartsAt { get; private set; }
    public bool IsHighlighted { get; private set; }
    public int DisplayOrder { get; private set; }
    public bool IsActive { get; private set; } = true;
    public DateTime CreatedAtUtc { get; private set; }
    public DateTime UpdatedAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    public ICollection<PlanPrice> Prices { get; private set; } = [];

    private SubscriptionPlan() { }

    public static SubscriptionPlan Create(
        string code,
        CompanyType audience,
        string displayNameEn,
        string displayNameAr,
        bool startsAt,
        bool isHighlighted,
        int displayOrder,
        DateTime utcNow)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(code);
        ArgumentException.ThrowIfNullOrWhiteSpace(displayNameEn);
        ArgumentException.ThrowIfNullOrWhiteSpace(displayNameAr);

        if (audience is not (CompanyType.Developer or CompanyType.Brokerage))
        {
            throw new ArgumentOutOfRangeException(nameof(audience), "Plan audience must be Developer or Brokerage.");
        }

        return new SubscriptionPlan
        {
            Id = Guid.CreateVersion7(),
            Code = code.Trim().ToLowerInvariant(),
            Audience = audience,
            DisplayNameEn = displayNameEn.Trim(),
            DisplayNameAr = displayNameAr.Trim(),
            StartsAt = startsAt,
            IsHighlighted = isHighlighted,
            DisplayOrder = displayOrder,
            IsActive = true,
            CreatedAtUtc = utcNow,
            UpdatedAtUtc = utcNow
        };
    }
}

using Platform.Shared.Entities;

namespace Platform.Modules.Billing.Domain;

/// <summary>A code that lowers the price of one payment for a plan. Every company can use it once.</summary>
public sealed class DiscountCode : BaseEntity
{
    public string Code { get; private set; } = string.Empty;
    public int PercentOff { get; private set; }

    /// <summary>Null allows every plan.</summary>
    public string? PlanCode { get; private set; }

    public int? MaxUses { get; private set; }
    public DateTime StartsAtUtc { get; private set; }
    public DateTime EndsAtUtc { get; private set; }
    public bool IsStopped { get; private set; }

    private DiscountCode() { }

    public static string Normalize(string code) => code.Trim().ToUpperInvariant();

    public static DiscountCode Create(string code, int percentOff, string? planCode, int? maxUses, DateTime startsAtUtc, DateTime endsAtUtc, DateTime utcNow) => new()
    {
        Code = Normalize(code),
        PercentOff = percentOff,
        PlanCode = planCode,
        MaxUses = maxUses,
        StartsAtUtc = startsAtUtc,
        EndsAtUtc = endsAtUtc,
        CreatedAtUtc = utcNow
    };

    public bool IsOpenAt(DateTime utcNow) => !IsStopped && StartsAtUtc <= utcNow && utcNow < EndsAtUtc;

    public bool Covers(string planCode) => PlanCode is null || PlanCode == planCode;

    public long Apply(long amountCents) => amountCents - (amountCents * PercentOff / 100);

    public void Stop(DateTime utcNow)
    {
        IsStopped = true;
        UpdatedAtUtc = utcNow;
    }
}

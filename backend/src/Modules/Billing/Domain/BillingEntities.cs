using Platform.Shared.Entities;

namespace Platform.Modules.Billing.Domain;

public enum BillingAudienceType : byte
{
    Developer = 1,
    Brokerage = 2,
    AddOn = 3,
    LaunchBoost = 4
}

public enum PaymentTransactionStatus : byte
{
    Pending = 1,
    Succeeded = 2,
    Failed = 3,
    Refunded = 4
}

public enum SubscriptionStatus : byte
{
    Active = 1,
    PastDue = 2,
    Cancelled = 3,
    Expired = 4
}

public static class BillingRegions
{
    public const string Egypt = "EG";
    public const string SaudiArabia = "SA";
    public const string UnitedArabEmirates = "AE";
    public const string International = "INTL";

    public static string NormalizeToSupportedRegion(string? countryCode)
    {
        if (string.IsNullOrWhiteSpace(countryCode))
        {
            return International;
        }

        return countryCode.Trim().ToUpperInvariant() switch
        {
            Egypt => Egypt,
            SaudiArabia => SaudiArabia,
            UnitedArabEmirates => UnitedArabEmirates,
            _ => International
        };
    }

    public static (string CurrencyCode, string CurrencySymbol) CurrencyFor(string regionCode) => regionCode switch
    {
        Egypt => ("EGP", "EGP"),
        SaudiArabia => ("SAR", "SAR"),
        UnitedArabEmirates => ("AED", "AED"),
        _ => ("USD", "$")
    };
}

public sealed class PricingPlan : IHasRowVersion
{
    public Guid Id { get; private set; }
    public string PlanCode { get; private set; } = string.Empty;
    public BillingAudienceType AudienceType { get; private set; }
    public string NameEn { get; private set; } = string.Empty;
    public string NameAr { get; private set; } = string.Empty;
    public string DescriptionEn { get; private set; } = string.Empty;
    public string DescriptionAr { get; private set; } = string.Empty;
    public int? IncludedSeats { get; private set; }
    public int? IncludedSeatsEgypt { get; private set; }
    /// <summary>Null means unlimited.</summary>
    public int? IncludedProjects { get; private set; }
    /// <summary>Null means unlimited.</summary>
    public int? IncludedAiMessages { get; private set; }
    public bool StartsAt { get; private set; }
    public bool IsHighlighted { get; private set; }
    public bool GrantsPlatformVip { get; private set; }
    public string FeaturesJson { get; private set; } = "[]";
    public bool IsActive { get; private set; } = true;
    public int SortOrder { get; private set; }
    public DateTime CreatedAtUtc { get; private set; }
    public DateTime UpdatedAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    public ICollection<RegionalPlanPrice> RegionalPrices { get; private set; } = [];

    private PricingPlan() { }

    public static PricingPlan Create(
        string planCode,
        BillingAudienceType audienceType,
        string nameEn,
        string nameAr,
        string descriptionEn,
        string descriptionAr,
        int? includedSeats,
        int? includedSeatsEgypt,
        bool startsAt,
        bool isHighlighted,
        bool grantsPlatformVip,
        string featuresJson,
        int sortOrder,
        DateTime utcNow)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(planCode);
        return new PricingPlan
        {
            Id = Guid.CreateVersion7(),
            PlanCode = planCode.Trim().ToUpperInvariant(),
            AudienceType = audienceType,
            NameEn = nameEn.Trim(),
            NameAr = nameAr.Trim(),
            DescriptionEn = descriptionEn.Trim(),
            DescriptionAr = descriptionAr.Trim(),
            IncludedSeats = includedSeats,
            IncludedSeatsEgypt = includedSeatsEgypt,
            StartsAt = startsAt,
            IsHighlighted = isHighlighted,
            GrantsPlatformVip = grantsPlatformVip,
            FeaturesJson = string.IsNullOrWhiteSpace(featuresJson) ? "[]" : featuresJson,
            IsActive = true,
            SortOrder = sortOrder,
            CreatedAtUtc = utcNow,
            UpdatedAtUtc = utcNow
        };
    }

    public void SetUsageLimits(int? includedProjects, int? includedAiMessages)
    {
        IncludedProjects = includedProjects;
        IncludedAiMessages = includedAiMessages;
    }

    public int? GetIncludedSeatsForRegion(string regionCode)
        => string.Equals(regionCode, BillingRegions.Egypt, StringComparison.OrdinalIgnoreCase) && IncludedSeatsEgypt.HasValue
            ? IncludedSeatsEgypt.Value
            : IncludedSeats;

    public void UpdateMetadata(
        string nameEn,
        string nameAr,
        string descriptionEn,
        string descriptionAr,
        int? includedSeats,
        int? includedSeatsEgypt,
        bool startsAt,
        bool isHighlighted,
        bool grantsPlatformVip,
        string featuresJson,
        int sortOrder,
        DateTime utcNow)
    {
        NameEn = nameEn.Trim();
        NameAr = nameAr.Trim();
        DescriptionEn = descriptionEn.Trim();
        DescriptionAr = descriptionAr.Trim();
        IncludedSeats = includedSeats;
        IncludedSeatsEgypt = includedSeatsEgypt;
        StartsAt = startsAt;
        IsHighlighted = isHighlighted;
        GrantsPlatformVip = grantsPlatformVip;
        FeaturesJson = string.IsNullOrWhiteSpace(featuresJson) ? "[]" : featuresJson;
        SortOrder = sortOrder;
        UpdatedAtUtc = utcNow;
    }
}

/// <summary>
/// Regional price row strictly enforcing the Marketing Anchor Rule:
/// ActualAmount is ALREADY the final post-discount price billed via Paymob.
/// DisplayOriginalAmount is strictly a cosmetic strikethrough UI anchor (never discounted again!).
/// </summary>
public sealed class RegionalPlanPrice : IHasRowVersion
{
    public Guid Id { get; private set; }
    public Guid PricingPlanId { get; private set; }
    public PricingPlan Plan { get; private set; } = null!;
    public string RegionCode { get; private set; } = BillingRegions.International;
    public string CurrencyCode { get; private set; } = "USD";
    public decimal? DisplayOriginalAmount { get; private set; }
    public decimal ActualAmount { get; private set; }
    public string? MarketingDiscountBadge { get; private set; }
    public string PaymobIntegrationKey { get; private set; } = "INTL_USD";
    public bool IsActive { get; private set; } = true;
    public DateTime CreatedAtUtc { get; private set; }
    public DateTime UpdatedAtUtc { get; private set; }
    /// <summary>Set when an admin changed the price. The price list in the code then leaves this row alone.</summary>
    public DateTime? ChangedByAdminAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private RegionalPlanPrice() { }

    public static RegionalPlanPrice Create(
        Guid pricingPlanId,
        string regionCode,
        string currencyCode,
        decimal? displayOriginalAmount,
        decimal actualAmount,
        string? marketingDiscountBadge,
        string paymobIntegrationKey,
        DateTime utcNow)
    {
        ValidateAmounts(actualAmount, displayOriginalAmount);
        return new RegionalPlanPrice
        {
            Id = Guid.CreateVersion7(),
            PricingPlanId = pricingPlanId,
            RegionCode = BillingRegions.NormalizeToSupportedRegion(regionCode),
            CurrencyCode = currencyCode.Trim().ToUpperInvariant(),
            DisplayOriginalAmount = displayOriginalAmount,
            ActualAmount = actualAmount,
            MarketingDiscountBadge = string.IsNullOrWhiteSpace(marketingDiscountBadge) ? null : marketingDiscountBadge.Trim(),
            PaymobIntegrationKey = paymobIntegrationKey.Trim(),
            IsActive = true,
            CreatedAtUtc = utcNow,
            UpdatedAtUtc = utcNow
        };
    }

    public void Update(
        string currencyCode,
        decimal? displayOriginalAmount,
        decimal actualAmount,
        string? marketingDiscountBadge,
        string paymobIntegrationKey,
        bool isActive,
        DateTime utcNow)
    {
        ValidateAmounts(actualAmount, displayOriginalAmount);
        CurrencyCode = currencyCode.Trim().ToUpperInvariant();
        DisplayOriginalAmount = displayOriginalAmount;
        ActualAmount = actualAmount;
        MarketingDiscountBadge = string.IsNullOrWhiteSpace(marketingDiscountBadge) ? null : marketingDiscountBadge.Trim();
        PaymobIntegrationKey = paymobIntegrationKey.Trim();
        IsActive = isActive;
        UpdatedAtUtc = utcNow;
    }

    /// <summary>New payments use the new price. Running subscriptions keep the price they were bought at.</summary>
    public void ChangeByAdmin(decimal actualAmount, decimal? displayOriginalAmount, DateTime utcNow)
    {
        ValidateAmounts(actualAmount, displayOriginalAmount);
        ActualAmount = actualAmount;
        DisplayOriginalAmount = displayOriginalAmount;
        MarketingDiscountBadge = displayOriginalAmount is { } original
            ? $"-{Math.Round((1 - (actualAmount / original)) * 100m)}%"
            : null;
        ChangedByAdminAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public long ToMinorUnits(int quantity = 1)
    {
        if (quantity < 1) throw new ArgumentOutOfRangeException(nameof(quantity));
        return (long)Math.Round(ActualAmount * quantity * 100m, MidpointRounding.AwayFromZero);
    }

    private static void ValidateAmounts(decimal actualAmount, decimal? displayOriginalAmount)
    {
        if (actualAmount < 0m)
        {
            throw new ArgumentOutOfRangeException(nameof(actualAmount), "ActualAmount cannot be negative.");
        }

        if (displayOriginalAmount.HasValue && displayOriginalAmount.Value <= actualAmount)
        {
            throw new ArgumentOutOfRangeException(nameof(displayOriginalAmount), "DisplayOriginalAmount must be strictly greater than ActualAmount.");
        }
    }
}

public sealed class PaymentTransaction : BaseEntity, ITenantOwned, IHasRowVersion
{
    public Guid TenantId { get; set; }
    public Guid PricingPlanId { get; private set; }
    public string PlanCode { get; private set; } = string.Empty;
    public int Quantity { get; private set; } = 1;
    public string RegionCode { get; private set; } = BillingRegions.International;
    public string CurrencyCode { get; private set; } = "USD";
    public long ExpectedAmountCents { get; private set; }
    public long? PaidAmountCents { get; private set; }
    public string? PaymobIntentionId { get; private set; }
    public string? PaymobOrderId { get; private set; }
    public string? PaymobTransactionId { get; private set; }
    public string? CheckoutUrl { get; private set; }
    public PaymentTransactionStatus Status { get; private set; } = PaymentTransactionStatus.Pending;
    public string IdempotencyKey { get; private set; } = string.Empty;
    public string? FailureReason { get; private set; }
    public string? RawWebhookPayloadJson { get; private set; }
    public DateTime? CompletedAtUtc { get; private set; }
    /// <summary>The code that lowered this payment. The expected amount already has the discount.</summary>
    public string? DiscountCode { get; private set; }
    /// <summary>The project a Launch Boost promotes.</summary>
    public Guid? TargetProjectId { get; private set; }
    /// <summary>Set when the campaign of a paid Launch Boost exists. The maintenance job retries while it is null.</summary>
    public DateTime? BoostDeliveredAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private PaymentTransaction() { }

    public static PaymentTransaction CreatePending(
        Guid tenantId,
        Guid pricingPlanId,
        string planCode,
        int quantity,
        string regionCode,
        string currencyCode,
        long expectedAmountCents,
        string idempotencyKey,
        DateTime utcNow,
        Guid? targetProjectId = null,
        string? discountCode = null)
    {
        if (expectedAmountCents <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(expectedAmountCents), "ExpectedAmountCents must be greater than zero.");
        }

        return new PaymentTransaction
        {
            TenantId = tenantId,
            PricingPlanId = pricingPlanId,
            PlanCode = planCode.Trim().ToUpperInvariant(),
            Quantity = Math.Max(1, quantity),
            RegionCode = BillingRegions.NormalizeToSupportedRegion(regionCode),
            CurrencyCode = currencyCode.Trim().ToUpperInvariant(),
            ExpectedAmountCents = expectedAmountCents,
            Status = PaymentTransactionStatus.Pending,
            IdempotencyKey = idempotencyKey.Trim(),
            TargetProjectId = targetProjectId,
            DiscountCode = discountCode,
            CreatedAtUtc = utcNow
        };
    }

    /// <summary>A settled payment never goes back to pending or succeeded, whatever webhook is replayed.</summary>
    public bool IsSettled => Status is PaymentTransactionStatus.Succeeded or PaymentTransactionStatus.Refunded;

    public decimal UnitPrice => Math.Round(ExpectedAmountCents / 100m / Quantity, 2);

    public void MarkBoostDelivered(DateTime utcNow)
    {
        BoostDeliveredAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void MarkRefunded(string reason, string rawPayloadJson, DateTime utcNow)
    {
        Status = PaymentTransactionStatus.Refunded;
        FailureReason = reason;
        RawWebhookPayloadJson = rawPayloadJson;
        UpdatedAtUtc = utcNow;
    }

    public void MarkBoostWithdrawn(DateTime utcNow)
    {
        BoostDeliveredAtUtc = null;
        UpdatedAtUtc = utcNow;
    }

    public void AttachIntention(string intentionId, string? orderId, string checkoutUrl, DateTime utcNow)
    {
        PaymobIntentionId = intentionId.Trim();
        PaymobOrderId = string.IsNullOrWhiteSpace(orderId) ? null : orderId.Trim();
        CheckoutUrl = checkoutUrl.Trim();
        UpdatedAtUtc = utcNow;
    }

    public void MarkSucceeded(string paymobTransactionId, string? orderId, long paidAmountCents, string rawPayloadJson, DateTime utcNow)
    {
        PaymobTransactionId = paymobTransactionId.Trim();
        if (!string.IsNullOrWhiteSpace(orderId)) PaymobOrderId = orderId.Trim();
        PaidAmountCents = paidAmountCents;
        Status = PaymentTransactionStatus.Succeeded;
        FailureReason = null;
        RawWebhookPayloadJson = rawPayloadJson;
        CompletedAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }

    public void MarkFailed(string? paymobTransactionId, string reason, string? rawPayloadJson, DateTime utcNow)
    {
        if (!string.IsNullOrWhiteSpace(paymobTransactionId)) PaymobTransactionId = paymobTransactionId.Trim();
        Status = PaymentTransactionStatus.Failed;
        FailureReason = reason.Trim()[..Math.Min(reason.Trim().Length, 500)];
        RawWebhookPayloadJson = rawPayloadJson;
        CompletedAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }
}

public sealed class TenantSubscription : BaseEntity, ITenantOwned, IHasRowVersion
{
    public Guid TenantId { get; set; }
    public Guid PricingPlanId { get; private set; }
    public string PlanCode { get; private set; } = string.Empty;
    public string RegionCode { get; private set; } = BillingRegions.International;
    public string CurrencyCode { get; private set; } = "USD";
    /// <summary>Price of one month.</summary>
    public decimal LockedActualAmount { get; private set; }
    public SubscriptionStatus Status { get; private set; } = SubscriptionStatus.Active;
    public DateTime CurrentPeriodStartUtc { get; private set; }
    public DateTime CurrentPeriodEndUtc { get; private set; }
    /// <summary>Always false for now: each month is a payment the customer makes, no card is charged by itself.</summary>
    public bool AutoRenew { get; private set; }
    public bool GrantsPlatformVip { get; private set; }
    /// <summary>True until Identity confirms the VIP badge matches this subscription. The maintenance job retries.</summary>
    public bool VipSyncPending { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private TenantSubscription() { }

    public static TenantSubscription ActivateNew(
        Guid tenantId,
        Guid pricingPlanId,
        string planCode,
        string regionCode,
        string currencyCode,
        decimal lockedActualAmount,
        DateTime startUtc,
        DateTime endUtc,
        bool grantsPlatformVip = false)
    {
        return new TenantSubscription
        {
            TenantId = tenantId,
            PricingPlanId = pricingPlanId,
            PlanCode = planCode.Trim().ToUpperInvariant(),
            RegionCode = BillingRegions.NormalizeToSupportedRegion(regionCode),
            CurrencyCode = currencyCode.Trim().ToUpperInvariant(),
            LockedActualAmount = lockedActualAmount,
            Status = SubscriptionStatus.Active,
            CurrentPeriodStartUtc = startUtc,
            CurrentPeriodEndUtc = endUtc,
            GrantsPlatformVip = grantsPlatformVip,
            VipSyncPending = grantsPlatformVip,
            CreatedAtUtc = startUtc
        };
    }

    public bool IsActiveAt(DateTime utcNow) => Status == SubscriptionStatus.Active && CurrentPeriodEndUtc > utcNow;

    public bool ShouldBePlatformVip => GrantsPlatformVip && Status == SubscriptionStatus.Active;

    /// <summary>
    /// The same plan adds months to the end. A different plan starts now, and the unused time of the old plan
    /// is carried over by its value, so cheap months never turn into months of a dearer plan.
    /// </summary>
    public void ApplyPayment(
        Guid pricingPlanId,
        string planCode,
        string regionCode,
        string currencyCode,
        decimal monthlyPrice,
        bool grantsPlatformVip,
        int months,
        DateTime nowUtc)
    {
        var isActive = IsActiveAt(nowUtc);
        if (isActive && PricingPlanId == pricingPlanId)
        {
            CurrentPeriodEndUtc = CurrentPeriodEndUtc.AddMonths(months);
        }
        else
        {
            var carriedOver = isActive ? CarryOverAtPrice(currencyCode, monthlyPrice, nowUtc) : TimeSpan.Zero;
            CurrentPeriodStartUtc = nowUtc;
            CurrentPeriodEndUtc = nowUtc.AddMonths(months) + carriedOver;
        }

        VipSyncPending = VipSyncPending || grantsPlatformVip || GrantsPlatformVip;
        PricingPlanId = pricingPlanId;
        PlanCode = planCode.Trim().ToUpperInvariant();
        RegionCode = BillingRegions.NormalizeToSupportedRegion(regionCode);
        CurrencyCode = currencyCode.Trim().ToUpperInvariant();
        LockedActualAmount = monthlyPrice;
        GrantsPlatformVip = grantsPlatformVip;
        Status = SubscriptionStatus.Active;
        UpdatedAtUtc = nowUtc;
    }

    public void ReversePayment(int months, DateTime nowUtc)
    {
        CurrentPeriodEndUtc = CurrentPeriodEndUtc.AddMonths(-months);
        UpdatedAtUtc = nowUtc;
        if (CurrentPeriodEndUtc <= nowUtc)
        {
            Expire(nowUtc);
        }
    }

    public void Expire(DateTime nowUtc)
    {
        Status = SubscriptionStatus.Expired;
        VipSyncPending = VipSyncPending || GrantsPlatformVip;
        UpdatedAtUtc = nowUtc;
    }

    public void MarkVipSynced() => VipSyncPending = false;

    private TimeSpan CarryOverAtPrice(string newCurrencyCode, decimal newMonthlyPrice, DateTime nowUtc)
    {
        if (newMonthlyPrice <= 0m || !string.Equals(CurrencyCode, newCurrencyCode.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            return TimeSpan.Zero;
        }

        return (CurrentPeriodEndUtc - nowUtc) * (double)(LockedActualAmount / newMonthlyPrice);
    }
}

/// <summary>A notice that already went out to a company, so it is not repeated.</summary>
public sealed class SentNotice : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public string Key { get; private set; } = string.Empty;

    private SentNotice() { }

    public static SentNotice Create(Guid tenantId, string key, DateTime utcNow) => new()
    {
        TenantId = tenantId,
        Key = key,
        CreatedAtUtc = utcNow
    };
}

/// <summary>All AI messages of one developer in one month, from the plan and from purchased credits. Kept for the accounts.</summary>
public sealed class TenantAiMonth : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    /// <summary>UTC month as yyyyMM.</summary>
    public int MonthKey { get; private set; }
    public int Messages { get; private set; }

    private TenantAiMonth() { }

    public static TenantAiMonth Create(Guid tenantId, int monthKey, DateTime utcNow) => new()
    {
        TenantId = tenantId,
        MonthKey = monthKey,
        Messages = 1,
        CreatedAtUtc = utcNow
    };
}

/// <summary>AI messages of one developer: what was used this month, and purchased credits that never expire.</summary>
public sealed class TenantAiUsage : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    /// <summary>UTC month as yyyyMM.</summary>
    public int MonthKey { get; private set; }
    public int UsedThisMonth { get; private set; }
    public int PurchasedBalance { get; private set; }

    private TenantAiUsage() { }

    public static TenantAiUsage Create(Guid tenantId, DateTime utcNow) => new()
    {
        TenantId = tenantId,
        MonthKey = MonthKeyOf(utcNow),
        CreatedAtUtc = utcNow
    };

    public void AddPurchased(int messages) => PurchasedBalance += messages;

    public void RemovePurchased(int messages) => PurchasedBalance = Math.Max(0, PurchasedBalance - messages);

    public static int MonthKeyOf(DateTime utcNow) => (utcNow.Year * 100) + utcNow.Month;
}


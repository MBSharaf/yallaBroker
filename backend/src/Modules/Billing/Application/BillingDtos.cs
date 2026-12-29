using Platform.Modules.Billing.Domain;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Billing.Application;

public sealed record ResolvedGeoRegion(
    string RegionCode,
    string CurrencyCode,
    string CurrencySymbol,
    bool IsGeoLocked,
    string ResolutionSource);

public sealed record RegionalPlanItemDto(
    string PlanCode,
    BillingAudienceType AudienceType,
    string NameEn,
    string NameAr,
    string DescriptionEn,
    string DescriptionAr,
    int? IncludedSeats,
    bool StartsAt,
    bool IsHighlighted,
    bool GrantsPlatformVip,
    IReadOnlyList<string> Features,
    string RegionCode,
    string CurrencyCode,
    decimal? DisplayOriginalAmount,
    decimal ActualAmount,
    string? MarketingDiscountBadge);

public sealed record BillingRegionalCatalogDto(
    string ResolvedRegion,
    string CurrencyCode,
    string CurrencySymbol,
    bool IsGeoLocked,
    string ResolutionSource,
    IReadOnlyList<RegionalPlanItemDto> DeveloperPlans,
    IReadOnlyList<RegionalPlanItemDto> BrokeragePlans,
    IReadOnlyList<RegionalPlanItemDto> AddOns,
    IReadOnlyList<RegionalPlanItemDto> LaunchBoosts);

/// <summary>
/// Server-side price authority: clients NEVER send amount, currency, or discount!
/// </summary>
public sealed record CreatePaymobCheckoutRequest(
    string PlanCode,
    int Quantity = 1,
    string? IdempotencyKey = null,
    Guid? TargetProjectId = null,
    string? DiscountCode = null);

public sealed record PaymobCheckoutResponse(
    Guid TransactionId,
    string PlanCode,
    string RegionCode,
    string CurrencyCode,
    long AmountCents,
    string PaymobIntentionId,
    string CheckoutUrl,
    bool IsSandbox);

public sealed record PaymentTransactionDto(
    Guid Id,
    string PlanCode,
    int Quantity,
    string RegionCode,
    string CurrencyCode,
    long ExpectedAmountCents,
    long? PaidAmountCents,
    PaymentTransactionStatus Status,
    string? PaymobIntentionId,
    string? PaymobTransactionId,
    string? FailureReason,
    DateTime CreatedAtUtc,
    DateTime? CompletedAtUtc,
    string? DiscountCode = null);

public sealed record TenantSubscriptionDto(
    Guid Id,
    string PlanCode,
    string RegionCode,
    string CurrencyCode,
    decimal LockedActualAmount,
    SubscriptionStatus Status,
    DateTime CurrentPeriodStartUtc,
    DateTime CurrentPeriodEndUtc,
    bool AutoRenew,
    int ExtraSeatsPurchased,
    int ExtraAiMessagesBalance,
    bool GrantsPlatformVip);

public sealed record PaymobWebhookProcessResult(
    bool Processed,
    bool DuplicateIgnored,
    Guid? TransactionId,
    string Status);

public static class BillingErrors
{
    public static readonly Error CompanyAuthRequired = Error.Forbidden("BILLING_COMPANY_REQUIRED", "An authenticated approved company account is required for checkout.");
    public static readonly Error PlanNotFound = Error.NotFound("BILLING_PLAN_NOT_FOUND", "The requested billing plan or add-on was not found.");
    public static readonly Error FreePlanNoCheckout = Error.Validation("FREE_PLAN_NO_CHECKOUT", "Free plans do not require Paymob checkout.");
    public static readonly Error AudienceMismatch = Error.Validation("PLAN_AUDIENCE_MISMATCH", "The selected plan does not match your company type.");
    public static readonly Error TransactionNotFound = Error.NotFound("PAYMENT_TRANSACTION_NOT_FOUND", "Payment transaction was not found.");
    public static readonly Error InvalidHmac = Error.Unauthorized("PAYMOB_INVALID_HMAC", "Invalid Paymob webhook HMAC signature.");
    public static readonly Error AmountOrCurrencyMismatch = Error.Conflict("PAYMOB_AMOUNT_MISMATCH", "Webhook paid amount or currency does not match the server-locked transaction.");
    public static readonly Error QuantityNotAllowed = Error.Validation("BILLING_QUANTITY_NOT_ALLOWED", "Plans allow 1 to 12 months, and a Launch Boost is bought one at a time.");
    public static readonly Error BoostProjectRequired = Error.Validation("BOOST_PROJECT_REQUIRED", "Choose the project this Launch Boost promotes.");
    public static readonly Error BoostProjectIneligible = Error.Conflict("BOOST_PROJECT_INELIGIBLE", "Only a published project that every brokerage can see can be boosted.");
    public static readonly Error SandboxDisabled = Error.Forbidden("SANDBOX_DISABLED", "Sandbox completion is only enabled in Development or Sandbox mode.");
}

/// <summary>A null limit means unlimited.</summary>
public sealed record CompanyUsageDto(
    string PlanCode,
    bool HasPaidPlan,
    int? MaxSeats,
    int? MaxProjects,
    int? MonthlyAiMessages,
    int AiMessagesUsedThisMonth,
    int PurchasedAiMessages,
    DateTime? WorksUntilUtc,
    bool IsStopped,
    CompanyPlanState State,
    int UsedSeats,
    int UsedProjects,
    DateTime? TrialStartedAtUtc = null);

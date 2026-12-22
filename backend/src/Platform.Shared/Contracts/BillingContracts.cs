namespace Platform.Shared.Contracts;

/// <summary>
/// Cross-module bridge owned by Identity allowing Billing to automatically activate or revoke
/// Brokerage Platform VIP status (IsPlatformVip = true -> 48h Early Access + Verified VIP Badge)
/// strictly upon verified Paymob payment settlement or subscription expiry.
/// </summary>
public interface ICompanyVipActivationBridge
{
    Task<bool> SetBrokeragePlatformVipAsync(
        Guid companyId,
        bool isPlatformVip,
        string reason,
        CancellationToken cancellationToken = default);
}

/// <summary>What a company may use right now. A null limit means unlimited.</summary>
public sealed record CompanyEntitlements(
    string PlanCode,
    bool HasPaidPlan,
    int? MaxSeats,
    int? MaxProjects,
    int? MonthlyAiMessages);

/// <summary>Owned by Billing. Other modules ask it before they add a seat or a project.</summary>
public interface ICompanyEntitlementReader
{
    Task<CompanyEntitlements> GetAsync(Guid companyId, CancellationToken cancellationToken = default);
}

/// <summary>Owned by Billing. Counts each broker message handed to a developer's AI agent.</summary>
public interface IAiMessageQuota
{
    /// <summary>Takes one message from the monthly allowance, then from purchased credits. False when both are spent.</summary>
    Task<bool> TryConsumeAsync(Guid developerTenantId, CancellationToken cancellationToken = default);
}

public sealed record PaidLaunchBoost(
    Guid PaymentTransactionId,
    Guid DeveloperTenantId,
    Guid ProjectId,
    Guid PurchasedByUserId,
    int DurationDays,
    int IncludedPushes,
    bool IncludesPinnedPost);

/// <summary>Owned by Marketplace. Turns a paid Launch Boost into a campaign.</summary>
public interface ILaunchBoostFulfillment
{
    Task<bool> IsProjectEligibleAsync(Guid developerTenantId, Guid projectId, CancellationToken cancellationToken = default);

    /// <summary>Safe to repeat: one payment creates one campaign.</summary>
    Task EnsureCampaignAsync(PaidLaunchBoost boost, CancellationToken cancellationToken = default);

    Task EndCampaignAsync(Guid paymentTransactionId, CancellationToken cancellationToken = default);
}

public sealed record CompanyBillingProfile(
    Abstractions.CompanyType CompanyType,
    string CountryCode,
    string Name,
    string ContactPersonName,
    string OfficialEmail,
    string PhoneNumber,
    string Address);

/// <summary>Owned by Identity. The company facts Billing needs for limits and invoices.</summary>
public interface ICompanyBillingProfileReader
{
    Task<CompanyBillingProfile?> GetAsync(Guid companyId, CancellationToken cancellationToken = default);
}

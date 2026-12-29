using Platform.Shared.Primitives;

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

public enum CompanyPlanState : byte
{
    Paid = 1,
    /// <summary>A developer without a running plan that still has days to pay.</summary>
    Grace = 2,
    Stopped = 3,
    /// <summary>A brokerage on the free plan.</summary>
    Free = 4,
    /// <summary>A new developer in the free first month, with everything open.</summary>
    Trial = 5
}

/// <summary>
/// What a company may use right now. A null limit means unlimited. A developer without a running plan keeps
/// working until <paramref name="WorksUntilUtc"/>. After that it is stopped: it can see and correct what it has, and add nothing.
/// </summary>
public sealed record CompanyEntitlements(
    string PlanCode,
    CompanyPlanState State,
    int? MaxSeats,
    int? MaxProjects,
    int? MonthlyAiMessages,
    DateTime? WorksUntilUtc,
    DateTime? TrialStartedAtUtc = null)
{
    public bool HasPaidPlan => State == CompanyPlanState.Paid;
    public bool IsStopped => State == CompanyPlanState.Stopped;
    public IReadOnlyList<string> LockedFeatures => PlanFeatures.LockedOn(PlanCode);
}

/// <summary>What counts against the plan now, and what was added in one month.</summary>
public sealed record CompanyCount(int Used, int Added)
{
    public static readonly CompanyCount None = new(0, 0);
}

/// <summary>Owned by Teams. Employees and open invitations of one company, or of all companies when the id is null.</summary>
public interface ICompanySeatCounter
{
    Task<IReadOnlyDictionary<Guid, CompanyCount>> CountAsync(Guid? companyId, DateOnly addedInMonth, CancellationToken cancellationToken = default);
}

/// <summary>Owned by Catalog. Projects of one company, or of all companies when the id is null.</summary>
public interface ICompanyProjectCounter
{
    Task<IReadOnlyDictionary<Guid, CompanyCount>> CountAsync(Guid? companyId, DateOnly addedInMonth, CancellationToken cancellationToken = default);
}

/// <summary>Owned by Billing. Other modules ask it before they add a seat or a project.</summary>
public interface ICompanyEntitlementReader
{
    Task<CompanyEntitlements> GetAsync(Guid companyId, CancellationToken cancellationToken = default);
}

public static class PlanErrors
{
    public static readonly Error PlanRequired = Error.Conflict("PLAN_REQUIRED", "The company has no running plan. Pay for a plan to continue.");

    public static async Task<Error?> FindStopAsync(this ICompanyEntitlementReader entitlements, Guid companyId, CancellationToken cancellationToken)
        => (await entitlements.GetAsync(companyId, cancellationToken)).IsStopped ? PlanRequired : null;
}

/// <summary>Owned by Billing. Counts each broker message handed to a developer's AI agent.</summary>
public interface IAiMessageQuota
{
    /// <summary>Takes one message from the monthly allowance, then from purchased credits. False when both are spent, or when the company is stopped.</summary>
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
    string Address,
    DateTime? ApprovedAtUtc);

public sealed record ListedCompany(Guid Id, CompanyBillingProfile Profile);

/// <summary>Owned by Identity. The company facts Billing needs for limits and invoices.</summary>
public interface ICompanyBillingProfileReader
{
    Task<CompanyBillingProfile?> GetAsync(Guid companyId, CancellationToken cancellationToken = default);

    /// <summary>Companies that were approved, the suspended ones included.</summary>
    Task<IReadOnlyList<ListedCompany>> ListAsync(Abstractions.CompanyType? type, string? search, CancellationToken cancellationToken = default);
}

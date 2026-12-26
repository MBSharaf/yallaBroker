using System.Collections.Frozen;
using Platform.Shared.Primitives;

namespace Platform.Shared.Contracts;

/// <summary>
/// Features that the price page names on some plans only. A plan is listed here when it does not name the feature.
/// DEV_ENTERPRISE and BRK_VIP lock nothing: the price page does not say whether they hold what the smaller plans hold.
/// </summary>
public static class PlanFeatures
{
    public const string Commissions = "commissions";
    public const string VipPartners = "vip_partners";
    public const string Reports = "reports";
    public const string TeamSupervision = "team_supervision";
    public const string CustomPermissions = "custom_permissions";

    private static readonly FrozenDictionary<string, string[]> LockedByPlan = new Dictionary<string, string[]>
    {
        ["DEV_STARTER"] = [Commissions, VipPartners, Reports],
        ["BRK_FREE"] = [Reports, TeamSupervision, CustomPermissions],
        ["BRK_PRO"] = [CustomPermissions]
    }.ToFrozenDictionary(StringComparer.OrdinalIgnoreCase);

    public static IReadOnlyList<string> LockedOn(string planCode) => LockedByPlan.GetValueOrDefault(planCode) ?? [];

    public static readonly Error Locked = Error.Conflict(
        "PLAN_FEATURE_LOCKED", "Your plan does not include this feature. Upgrade the plan to use it.");

    public static async Task<Error?> FindLockAsync(
        this ICompanyEntitlementReader entitlements, Guid companyId, string feature, CancellationToken cancellationToken)
        => (await entitlements.GetAsync(companyId, cancellationToken)).LockedFeatures.Contains(feature) ? Locked : null;
}

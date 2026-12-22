namespace Platform.Modules.Billing.Domain;

public static class BillingPlanCodes
{
    public const string BrokerageSeat = "ADDON_SEAT_BRK";
    public const string DeveloperSeat = "ADDON_SEAT_DEV";
    public const string AiTopUp = "ADDON_AI_5K";
    public const int AiTopUpMessages = 5_000;

    /// <summary>Limits of a company that has no paid plan, or whose plan ended.</summary>
    public const string DefaultBrokerage = "BRK_FREE";
    public const string DefaultDeveloper = "DEV_STARTER";

    public static readonly string[] SeatAddOns = [BrokerageSeat, DeveloperSeat];

    /// <summary>Featured days, push notifications and pinned community post each Launch Boost includes.</summary>
    public static readonly IReadOnlyDictionary<string, (int Days, int Pushes, bool PinnedPost)> LaunchBoosts =
        new Dictionary<string, (int Days, int Pushes, bool PinnedPost)>(StringComparer.OrdinalIgnoreCase)
        {
            ["BOOST_QUICK"] = (1, 1, false),
            ["BOOST_WEEKLY"] = (7, 1, false),
            ["BOOST_FULL"] = (14, 2, true)
        };
}

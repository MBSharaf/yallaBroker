namespace Platform.Modules.Billing.Domain;

public static class BillingPlanCodes
{
    public const string BrokerageSeat = "ADDON_SEAT_BRK";
    public const string DeveloperSeat = "ADDON_SEAT_DEV";
    public const string AiTopUp = "ADDON_AI_5K";
    public const int AiTopUpMessages = 5_000;

    /// <summary>How long a developer keeps working after the approval, or after its plan ended, before it must pay.</summary>
    public const int GraceDays = 3;

    /// <summary>A new developer's free first month, counted from the approval of the company.</summary>
    public const int TrialMonths = 1;

    /// <summary>The trial opens everything the biggest developer plan has.</summary>
    public const string TrialDeveloper = "DEV_ENTERPRISE";

    /// <summary>Limits of a brokerage without a paid plan, and of a developer that has not paid yet.</summary>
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

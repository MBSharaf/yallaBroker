using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Billing.Domain;

namespace Platform.Modules.Billing.Persistence;

/// <summary>
/// Idempotent seed service inserting/updating the exact Master 4-Region Pricing Catalog
/// (13 plans/items × 4 regions [EG, SA, AE, INTL] = 52 regional price rows).
/// Enforces the Marketing Anchor Rule: ActualAmount is ALREADY the final post-discount price!
/// </summary>
public static class BillingCatalogSeeder
{
    private sealed record PriceSpec(string Region, string Currency, decimal? DisplayOriginal, decimal Actual, string? Badge, string IntegrationKey);
    private sealed record PlanSpec(
        string Code,
        BillingAudienceType Audience,
        string NameEn,
        string NameAr,
        string DescEn,
        string DescAr,
        int? Seats,
        int? SeatsEgypt,
        bool StartsAt,
        bool Highlighted,
        bool GrantsVip,
        string[] FeaturesEn,
        int SortOrder,
        PriceSpec[] Prices);

    /// <summary>Limits the plan descriptions promise. A plan that is not listed has no such limit.</summary>
    private static readonly Dictionary<string, (int? Projects, int? AiMessages)> UsageLimits = new(StringComparer.OrdinalIgnoreCase)
    {
        ["DEV_STARTER"] = (2, 5_000),
        ["DEV_GROWTH"] = (6, 15_000),
        ["DEV_ENTERPRISE"] = (null, 40_000)
    };

    private static readonly PlanSpec[] Catalog =
    [
        // A. Developer Plans (Monthly)
        new("DEV_STARTER", BillingAudienceType.Developer, "Starter", "بداية",
            "Up to 2 projects, 10 staff seats, AI Agent (5,000 msgs/mo), Smart AI Excel import.",
            "حتى مشروعين، 10 موظفين، مساعد ذكي بحد 5,000 رسالة شهرياً، واستيراد Excel الذكي.",
            10, 10, false, false, false,
            ["Up to 2 Projects", "10 Staff Seats", "5,000 AI Messages / mo", "Smart AI Excel Import", "0% Sales Commission"],
            1,
            [
                new("EG", "EGP", 15_200m, 11_400m, "-25%", "EG_EGP"),
                new("SA", "SAR", 3_350m, 2_500m, "-25%", "SA_SAR"),
                new("AE", "AED", 3_850m, 2_900m, "-25%", "AE_AED"),
                new("INTL", "USD", 920m, 690m, "-25%", "INTL_USD")
            ]),
        new("DEV_GROWTH", BillingAudienceType.Developer, "Growth", "نمو",
            "Up to 6 projects, 30 staff seats, AI Agent (15,000 msgs/mo), Commissions & Private VIP Partners.",
            "حتى 6 مشاريع، 30 موظفاً، مساعد ذكي بحد 15,000 رسالة شهرياً، نظام العمولات وشركاء VIP الخاصين.",
            30, 30, false, true, false,
            ["Up to 6 Projects", "30 Staff Seats", "15,000 AI Messages / mo", "Commissions Engine (0% Cut)", "My VIP Partners Controls"],
            2,
            [
                new("EG", "EGP", 29_300m, 22_000m, "-25%", "EG_EGP"),
                new("SA", "SAR", 6_550m, 4_900m, "-25%", "SA_SAR"),
                new("AE", "AED", 7_350m, 5_500m, "-25%", "AE_AED"),
                new("INTL", "USD", 1_800m, 1_350m, "-25%", "INTL_USD")
            ]),
        new("DEV_ENTERPRISE", BillingAudienceType.Developer, "Enterprise", "كبار المطورين",
            "Unlimited projects & seats, 40,000 AI msgs/mo, ERP/CRM API integration & dedicated account manager.",
            "مشاريع وموظفون بلا حدود، 40,000 رسالة AI شهرياً، ربط ERP/CRM ومدير حساب خاص.",
            null, null, true, false, false,
            ["Unlimited Projects & Seats", "40,000 AI Messages / mo", "ERP / CRM API Integration", "Dedicated Account Manager", "0% Sales Commission"],
            3,
            [
                new("EG", "EGP", 64_000m, 48_000m, "-25%", "EG_EGP"),
                new("SA", "SAR", 13_300m, 10_000m, "-25%", "SA_SAR"),
                new("AE", "AED", 14_700m, 11_000m, "-25%", "AE_AED"),
                new("INTL", "USD", 3_600m, 2_700m, "-25%", "INTL_USD")
            ]),

        // B. Brokerage Plans (Monthly)
        new("BRK_FREE", BillingAudienceType.Brokerage, "Free", "مجانية",
            "Live marketplace access, developer AI chat, and certified CIL lead registration.",
            "تصفح المطورين والأسعار الحية، الشات مع المساعد الذكي، وتسجيل العملاء بإيصال CIL موثق.",
            3, 5, false, false, false,
            ["Live Developer Inventory", "Developer AI Assistant Chat", "Certified CIL Registration", "0% Sales Commission"],
            1,
            [
                new("EG", "EGP", null, 0m, null, "EG_EGP"),
                new("SA", "SAR", null, 0m, null, "SA_SAR"),
                new("AE", "AED", null, 0m, null, "AE_AED"),
                new("INTL", "USD", null, 0m, null, "INTL_USD")
            ]),
        new("BRK_PRO", BillingAudienceType.Brokerage, "Pro", "برو",
            "15 broker seats, team pipeline tracking, and live sales performance reports.",
            "15 مقعد بروكر، متابعة خط أعمال الفريق، وتقارير المبيعات الحية.",
            15, 15, false, false, false,
            ["15 Broker Seats", "Team Pipeline Supervision", "Live Reports & Exports", "0% Sales Commission"],
            2,
            [
                new("EG", "EGP", 4_550m, 3_400m, "-25%", "EG_EGP"),
                new("SA", "SAR", 650m, 490m, "-25%", "SA_SAR"),
                new("AE", "AED", 790m, 590m, "-25%", "AE_AED"),
                new("INTL", "USD", 199m, 149m, "-25%", "INTL_USD")
            ]),
        new("BRK_BUSINESS", BillingAudienceType.Brokerage, "Business", "بيزنس",
            "40 broker seats, custom RBAC Permission Builder, and advanced team analytics.",
            "40 مقعد بروكر، باني الصلاحيات المخصص بالكامل، وتحليلات فريق متقدمة.",
            40, 40, false, false, false,
            ["40 Broker Seats", "Custom Permission Builder", "DataScope Team Controls", "Advanced Analytics & CSV"],
            3,
            [
                new("EG", "EGP", 9_850m, 7_400m, "-25%", "EG_EGP"),
                new("SA", "SAR", 1_670m, 1_250m, "-25%", "SA_SAR"),
                new("AE", "AED", 1_850m, 1_390m, "-25%", "AE_AED"),
                new("INTL", "USD", 465m, 349m, "-25%", "INTL_USD")
            ]),
        new("BRK_VIP", BillingAudienceType.Brokerage, "VIP", "VIP",
            "40 seats + 48-hour Platform VIP Early Access before market release + Verified VIP Badge.",
            "40 مقعداً + الإطلاق المبكر قبل السوق بـ 48 ساعة + شارة شركة VIP معتمدة.",
            40, 40, false, true, true,
            ["40 Broker Seats", "48h Platform VIP Early Access", "Verified VIP Company Badge", "Priority Early Launch Push"],
            4,
            [
                new("EG", "EGP", 15_200m, 11_400m, "-25%", "EG_EGP"),
                new("SA", "SAR", 2_650m, 1_990m, "-25%", "SA_SAR"),
                new("AE", "AED", 2_950m, 2_200m, "-25%", "AE_AED"),
                new("INTL", "USD", 732m, 549m, "-25%", "INTL_USD")
            ]),

        // C. Add-Ons (No Strikethrough)
        new("ADDON_SEAT_BRK", BillingAudienceType.AddOn, "Extra Brokerage Seat", "مقعد إضافي لشركة التسويق",
            "Add 1 extra monthly broker seat to your brokerage team.",
            "إضافة مقعد موظف/بروكر إضافي شهرياً لفريق شركة التسويق.",
            1, 1, false, false, false,
            ["Monthly Seat Add-On", "Instant Activation"],
            1,
            [
                new("EG", "EGP", null, 100m, null, "EG_EGP"),
                new("SA", "SAR", null, 25m, null, "SA_SAR"),
                new("AE", "AED", null, 30m, null, "AE_AED"),
                new("INTL", "USD", null, 15m, null, "INTL_USD")
            ]),
        new("ADDON_SEAT_DEV", BillingAudienceType.AddOn, "Extra Developer Seat", "مقعد إضافي للمطور العقاري",
            "Add 1 extra monthly employee seat to your developer workspace.",
            "إضافة مقعد موظف إضافي شهرياً لفريق شركة التطوير.",
            1, 1, false, false, false,
            ["Monthly Seat Add-On", "Instant Activation"],
            2,
            [
                new("EG", "EGP", null, 150m, null, "EG_EGP"),
                new("SA", "SAR", null, 40m, null, "SA_SAR"),
                new("AE", "AED", null, 45m, null, "AE_AED"),
                new("INTL", "USD", null, 25m, null, "INTL_USD")
            ]),
        new("ADDON_AI_5K", BillingAudienceType.AddOn, "AI Agent Top-Up (5,000 msgs)", "شحن 5,000 رسالة مساعد ذكي",
            "One-time top-up of 5,000 isolated AI Agent messages.",
            "شحن إضافي لـ 5,000 رسالة للمساعد الذكي المعزول لشركتك.",
            null, null, false, false, false,
            ["5,000 AI Messages", "Zero Expiry"],
            3,
            [
                new("EG", "EGP", null, 2_000m, null, "EG_EGP"),
                new("SA", "SAR", null, 350m, null, "SA_SAR"),
                new("AE", "AED", null, 390m, null, "AE_AED"),
                new("INTL", "USD", null, 99m, null, "INTL_USD")
            ]),

        // D. Launch Boost Ads (No Strikethrough — Platform Anti-Spam 1 push/day)
        new("BOOST_QUICK", BillingAudienceType.LaunchBoost, "Launch Boost — Quick Push", "إشعار إطلاق سريع (يوم واحد)",
            "1 targeted Launch Boost Push to verified brokerages (capped at 1 push/day platform-wide).",
            "إشعار إطلاق فوري لشركات التسويق المعتمدة (بحد أقصى إشعار واحد يومياً على المنصة).",
            null, null, false, false, false,
            ["1 Launch Boost Push", "Deep Link to Project", "Impressions & Clicks Report"],
            1,
            [
                new("EG", "EGP", null, 7_500m, null, "EG_EGP"),
                new("SA", "SAR", null, 2_500m, null, "SA_SAR"),
                new("AE", "AED", null, 3_000m, null, "AE_AED"),
                new("INTL", "USD", null, 750m, null, "INTL_USD")
            ]),
        new("BOOST_WEEKLY", BillingAudienceType.LaunchBoost, "Launch Boost — Weekly Featured + Push", "باقة أسبوعية (تثبيت + إشعار)",
            "7-day Marketplace Featured Slot + 1 Launch Boost Push notification.",
            "تثبيت المشروع في أول الصفحة الرئيسية أسبوعاً كاملاً + إشعار إطلاق فوري.",
            null, null, false, true, false,
            ["7-Day Featured Slot", "1 Launch Boost Push", "Live CTR & CSV Report"],
            2,
            [
                new("EG", "EGP", null, 20_000m, null, "EG_EGP"),
                new("SA", "SAR", null, 6_000m, null, "SA_SAR"),
                new("AE", "AED", null, 7_000m, null, "AE_AED"),
                new("INTL", "USD", null, 1_750m, null, "INTL_USD")
            ]),
        new("BOOST_FULL", BillingAudienceType.LaunchBoost, "Launch Boost — Full 2-Week Campaign", "حملة إطلاق كاملة (أسبوعان)",
            "14-day Marketplace Featured Slot + Community Pin + 2 Launch Boost Pushes.",
            "تثبيت أسبوعين في الصفحة الرئيسية + تثبيت في المجتمع + إشعاران للإطلاق.",
            null, null, false, false, false,
            ["14-Day Featured Slot", "Pinned Community Post", "2 Launch Boost Pushes", "Full CSV Analytics"],
            3,
            [
                new("EG", "EGP", null, 40_000m, null, "EG_EGP"),
                new("SA", "SAR", null, 12_000m, null, "SA_SAR"),
                new("AE", "AED", null, 14_000m, null, "AE_AED"),
                new("INTL", "USD", null, 3_500m, null, "INTL_USD")
            ])
    ];

    public static async Task SeedAsync(BillingDbContext db, CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var existingPlans = await db.PricingPlans
            .Include(p => p.RegionalPrices)
            .ToDictionaryAsync(p => p.PlanCode, StringComparer.OrdinalIgnoreCase, ct);

        foreach (var spec in Catalog)
        {
            var featuresJson = JsonSerializer.Serialize(spec.FeaturesEn);
            if (!existingPlans.TryGetValue(spec.Code, out var plan))
            {
                plan = PricingPlan.Create(
                    spec.Code, spec.Audience, spec.NameEn, spec.NameAr, spec.DescEn, spec.DescAr,
                    spec.Seats, spec.SeatsEgypt, spec.StartsAt, spec.Highlighted, spec.GrantsVip,
                    featuresJson, spec.SortOrder, now);
                db.PricingPlans.Add(plan);
                existingPlans[spec.Code] = plan;
            }
            else
            {
                plan.UpdateMetadata(
                    spec.NameEn, spec.NameAr, spec.DescEn, spec.DescAr,
                    spec.Seats, spec.SeatsEgypt, spec.StartsAt, spec.Highlighted, spec.GrantsVip,
                    featuresJson, spec.SortOrder, now);
            }

            var (projects, aiMessages) = UsageLimits.GetValueOrDefault(spec.Code);
            plan.SetUsageLimits(projects, aiMessages);

            var priceByRegion = plan.RegionalPrices.ToDictionary(rp => rp.RegionCode, StringComparer.OrdinalIgnoreCase);
            foreach (var pSpec in spec.Prices)
            {
                if (!priceByRegion.TryGetValue(pSpec.Region, out var rp))
                {
                    plan.RegionalPrices.Add(RegionalPlanPrice.Create(
                        plan.Id, pSpec.Region, pSpec.Currency, pSpec.DisplayOriginal,
                        pSpec.Actual, pSpec.Badge, pSpec.IntegrationKey, now));
                }
                else if (rp.ChangedByAdminAtUtc is null)
                {
                    rp.Update(pSpec.Currency, pSpec.DisplayOriginal, pSpec.Actual, pSpec.Badge, pSpec.IntegrationKey, true, now);
                }
            }
        }

        await db.SaveChangesAsync(ct);
    }
}

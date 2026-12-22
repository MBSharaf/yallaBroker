using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting.Internal;
using Platform.Modules.Billing;
using Platform.Modules.Billing.Application;
using Platform.Modules.Billing.Domain;
using Shouldly;

namespace Platform.UnitTests;

public sealed class BillingAndPaymobTests
{
    [Theory]
    [InlineData("EG", "EG", "EGP", "EGP")]
    [InlineData("eg", "EG", "EGP", "EGP")]
    [InlineData("SA", "SA", "SAR", "SAR")]
    [InlineData("AE", "AE", "AED", "AED")]
    [InlineData("US", "INTL", "USD", "$")]
    [InlineData("GB", "INTL", "USD", "$")]
    [InlineData("DE", "INTL", "USD", "$")]
    [InlineData("QA", "INTL", "USD", "$")]
    [InlineData("", "INTL", "USD", "$")]
    [InlineData(null, "INTL", "USD", "$")]
    public void BillingRegions_Normalizes4RegionsWithStrictInternationalUsdFallback(
        string? input,
        string expectedRegion,
        string expectedCurrency,
        string expectedSymbol)
    {
        var region = BillingRegions.NormalizeToSupportedRegion(input);
        region.ShouldBe(expectedRegion);

        var (currency, symbol) = BillingRegions.CurrencyFor(region);
        currency.ShouldBe(expectedCurrency);
        symbol.ShouldBe(expectedSymbol);
    }

    [Theory]
    [InlineData(11_400, 15_200, 1, 1_140_000)]
    [InlineData(22_000, 29_300, 1, 2_200_000)]
    [InlineData(2_500, 3_350, 1, 250_000)]
    [InlineData(549, 732, 1, 54_900)]
    [InlineData(100, null, 5, 50_000)]
    public void RegionalPlanPrice_ToMinorUnits_EnforcesZeroDoubleDiscountMarketingAnchorRule(
        decimal actualAmount,
        int? displayOriginalInt,
        int quantity,
        long expectedMinorUnits)
    {
        decimal? displayOriginal = displayOriginalInt.HasValue ? displayOriginalInt.Value : null;
        var price = RegionalPlanPrice.Create(
            Guid.CreateVersion7(),
            "EG",
            "EGP",
            displayOriginal,
            actualAmount,
            displayOriginal.HasValue ? "-25%" : null,
            "EG_EGP",
            DateTime.UtcNow);

        // ActualAmount is ALREADY the final post-discount price — NEVER subtract 25% again!
        price.ToMinorUnits(quantity).ShouldBe(expectedMinorUnits);
    }

    [Fact]
    public void RegionalPlanPrice_RejectsNegativeOrInvalidMarketingAnchorAmounts()
    {
        Should.Throw<ArgumentOutOfRangeException>(() =>
            RegionalPlanPrice.Create(Guid.CreateVersion7(), "EG", "EGP", 10_000m, -1m, "-25%", "EG_EGP", DateTime.UtcNow));

        Should.Throw<ArgumentOutOfRangeException>(() =>
            RegionalPlanPrice.Create(Guid.CreateVersion7(), "EG", "EGP", 11_400m, 11_400m, "-25%", "EG_EGP", DateTime.UtcNow));

        Should.Throw<ArgumentOutOfRangeException>(() =>
            RegionalPlanPrice.Create(Guid.CreateVersion7(), "EG", "EGP", 9_000m, 11_400m, "-25%", "EG_EGP", DateTime.UtcNow));
    }

    [Fact]
    public void PaymobHmacVerifier_PassesValidSignatureAndRejectsAnyTamperingConstantTime()
    {
        const string secret = "unit-test-paymob-hmac-secret-2026";
        var json = """
        {
          "id": 987654,
          "pending": false,
          "amount_cents": 1140000,
          "success": true,
          "is_auth": false,
          "is_capture": false,
          "is_standalone_payment": true,
          "is_voided": false,
          "is_refunded": false,
          "is_3d_secure": true,
          "integration_id": 445566,
          "has_parent_transaction": false,
          "order": { "id": 112233 },
          "created_at": "2026-12-22T02:00:00Z",
          "currency": "EGP",
          "error_occured": false,
          "owner": 999,
          "source_data": { "pan": "4242", "sub_type": "Visa", "type": "card" }
        }
        """;

        using var doc = JsonDocument.Parse(json);
        var concatenated = PaymobHmacVerifier.BuildConcatenatedPayload(doc.RootElement);
        concatenated.ShouldBe("11400002026-12-22T02:00:00ZEGPfalsefalse987654445566truefalsefalsefalsetruefalse112233999false4242Visacardtrue");

        var validHmac = PaymobHmacVerifier.ComputeHmacSha512Hex(secret, concatenated);
        PaymobHmacVerifier.VerifyConstantTime(secret, doc.RootElement, validHmac).ShouldBeTrue();
        PaymobHmacVerifier.VerifyConstantTime(secret, doc.RootElement, validHmac.ToUpperInvariant()).ShouldBeTrue();

        // Wrong secret / single-character hex flip / empty signature -> FALSE
        PaymobHmacVerifier.VerifyConstantTime("wrong-secret", doc.RootElement, validHmac).ShouldBeFalse();
        var flipped = (validHmac[0] == 'a' ? 'b' : 'a') + validHmac[1..];
        PaymobHmacVerifier.VerifyConstantTime(secret, doc.RootElement, flipped).ShouldBeFalse();
        PaymobHmacVerifier.VerifyConstantTime(secret, doc.RootElement, null).ShouldBeFalse();

        // Tampered amount_cents against original HMAC -> FALSE
        using var tamperedDoc = JsonDocument.Parse(json.Replace("1140000", "100", StringComparison.Ordinal));
        PaymobHmacVerifier.VerifyConstantTime(secret, tamperedDoc.RootElement, validHmac).ShouldBeFalse();
    }

    private static readonly DateTime Now = new(2027, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void ApplyPayment_ShouldAddMonths_WhenThePlanIsTheSame()
    {
        var planId = Guid.CreateVersion7();
        var subscription = TenantSubscription.ActivateNew(Guid.CreateVersion7(), planId, "BRK_PRO", "EG", "EGP", 3_400m, Now, Now.AddMonths(1));

        subscription.ApplyPayment(planId, "BRK_PRO", "EG", "EGP", 3_400m, false, 2, Now.AddDays(10));

        subscription.CurrentPeriodEndUtc.ShouldBe(Now.AddMonths(3));
        subscription.CurrentPeriodStartUtc.ShouldBe(Now);
    }

    [Fact]
    public void ApplyPayment_ShouldCarryOldTimeByItsValue_WhenThePlanIsDearer()
    {
        var subscription = TenantSubscription.ActivateNew(Guid.CreateVersion7(), Guid.CreateVersion7(), "BRK_PRO", "EG", "EGP", 3_000m, Now, Now.AddDays(40));

        subscription.ApplyPayment(Guid.CreateVersion7(), "BRK_VIP", "EG", "EGP", 12_000m, true, 1, Now);

        // 40 days at 3,000 are worth 10 days at 12,000.
        subscription.CurrentPeriodEndUtc.ShouldBe(Now.AddMonths(1).AddDays(10));
        subscription.VipSyncPending.ShouldBeTrue();
    }

    [Theory]
    [InlineData("Production", "true", true)]
    [InlineData("Production", null, false)]
    [InlineData("Development", "true", false)]
    public void Sandbox_ShouldStopProductionFromStarting(string environmentName, string? sandbox, bool shouldThrow)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["PAYMOB_USE_SANDBOX"] = sandbox,
                ["SQL_SERVER_CONNECTION_STRING"] = "Server=unused;Database=unused;Integrated Security=True"
            })
            .Build();
        var register = () => { new ServiceCollection().AddBillingModule(configuration, new HostingEnvironment { EnvironmentName = environmentName }); };

        if (shouldThrow)
        {
            register.ShouldThrow<InvalidOperationException>().Message.ShouldContain("PAYMOB_USE_SANDBOX");
        }
        else
        {
            register.ShouldNotThrow();
        }
    }
}

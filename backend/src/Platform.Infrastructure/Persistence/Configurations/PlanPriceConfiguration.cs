using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Platform.Infrastructure.Pricing.Domain;
using Platform.Shared.Pricing;

namespace Platform.Infrastructure.Persistence.Configurations;

public sealed class PlanPriceConfiguration(bool isSqlServer) : IEntityTypeConfiguration<PlanPrice>
{
    public void Configure(EntityTypeBuilder<PlanPrice> entity)
    {
        entity.ToTable("PlanPrices", isSqlServer ? "adm" : null);
        entity.HasKey(x => x.Id);

        entity.Property(x => x.PlanId).IsRequired();
        entity.Property(x => x.CountryCode)
            .HasMaxLength(PricingConstants.CountryCodeMaxLength)
            .IsRequired();
        entity.Property(x => x.Currency)
            .HasMaxLength(PricingConstants.CurrencyMaxLength)
            .IsRequired();
        entity.Property(x => x.Amount)
            .HasPrecision(18, 2)
            .IsRequired();
        entity.Property(x => x.RegularAmount)
            .HasPrecision(18, 2);
        entity.Property(x => x.IsActive).IsRequired();
        entity.Property(x => x.CreatedAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");
        entity.Property(x => x.UpdatedAtUtc).HasColumnType(isSqlServer ? "datetime2(3)" : "TEXT");

        if (isSqlServer)
        {
            entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
        }
        else
        {
            entity.Property(x => x.RowVersion).IsConcurrencyToken().HasDefaultValue(new byte[] { 1 });
        }

        entity.HasOne(x => x.Plan)
            .WithMany(p => p.Prices)
            .HasForeignKey(x => x.PlanId)
            .OnDelete(DeleteBehavior.Cascade);

        entity.HasIndex(x => new { x.PlanId, x.CountryCode })
            .IsUnique()
            .HasDatabaseName("UQ_PlanPrices_PlanId_CountryCode");

        entity.HasIndex(x => new { x.CountryCode, x.IsActive })
            .HasDatabaseName("IX_PlanPrices_CountryCode_IsActive");

        entity.HasData(BuildSeedPrices());
    }

    private static object[] BuildSeedPrices() =>
    [
        // Egypt (EG — EGP): Official approved prices with 25% launch offer
        PriceRow(1, PricingSeedData.StarterPlanId, "EG", "EGP", 8550m, 11400m),
        PriceRow(2, PricingSeedData.GrowthPlanId, "EG", "EGP", 16500m, 22000m),
        PriceRow(3, PricingSeedData.EnterprisePlanId, "EG", "EGP", 36000m, 48000m),
        PriceRow(4, PricingSeedData.FreePlanId, "EG", "EGP", 0m, null),
        PriceRow(5, PricingSeedData.ProPlanId, "EG", "EGP", 2550m, 3400m),
        PriceRow(6, PricingSeedData.BusinessPlanId, "EG", "EGP", 5550m, 7400m),
        PriceRow(7, PricingSeedData.VipPlanId, "EG", "EGP", 8550m, 11400m),

        // Saudi Arabia (SA — SAR): Regional launch pricing (25% off regular)
        PriceRow(8, PricingSeedData.StarterPlanId, "SA", "SAR", 900m, 1200m),
        PriceRow(9, PricingSeedData.GrowthPlanId, "SA", "SAR", 1800m, 2400m),
        PriceRow(10, PricingSeedData.EnterprisePlanId, "SA", "SAR", 3750m, 5000m),
        PriceRow(11, PricingSeedData.FreePlanId, "SA", "SAR", 0m, null),
        PriceRow(12, PricingSeedData.ProPlanId, "SA", "SAR", 300m, 400m),
        PriceRow(13, PricingSeedData.BusinessPlanId, "SA", "SAR", 600m, 800m),
        PriceRow(14, PricingSeedData.VipPlanId, "SA", "SAR", 900m, 1200m),

        // United Arab Emirates (AE — AED): Regional launch pricing (25% off regular)
        PriceRow(15, PricingSeedData.StarterPlanId, "AE", "AED", 900m, 1200m),
        PriceRow(16, PricingSeedData.GrowthPlanId, "AE", "AED", 1800m, 2400m),
        PriceRow(17, PricingSeedData.EnterprisePlanId, "AE", "AED", 3750m, 5000m),
        PriceRow(18, PricingSeedData.FreePlanId, "AE", "AED", 0m, null),
        PriceRow(19, PricingSeedData.ProPlanId, "AE", "AED", 300m, 400m),
        PriceRow(20, PricingSeedData.BusinessPlanId, "AE", "AED", 600m, 800m),
        PriceRow(21, PricingSeedData.VipPlanId, "AE", "AED", 900m, 1200m),

        // Global Fallback (DEFAULT — USD): Served when user's country is not explicitly configured
        PriceRow(22, PricingSeedData.StarterPlanId, PricingConstants.DefaultCountryCode, PricingConstants.DefaultCurrency, 240m, 320m),
        PriceRow(23, PricingSeedData.GrowthPlanId, PricingConstants.DefaultCountryCode, PricingConstants.DefaultCurrency, 480m, 640m),
        PriceRow(24, PricingSeedData.EnterprisePlanId, PricingConstants.DefaultCountryCode, PricingConstants.DefaultCurrency, 1050m, 1400m),
        PriceRow(25, PricingSeedData.FreePlanId, PricingConstants.DefaultCountryCode, PricingConstants.DefaultCurrency, 0m, null),
        PriceRow(26, PricingSeedData.ProPlanId, PricingConstants.DefaultCountryCode, PricingConstants.DefaultCurrency, 75m, 100m),
        PriceRow(27, PricingSeedData.BusinessPlanId, PricingConstants.DefaultCountryCode, PricingConstants.DefaultCurrency, 165m, 220m),
        PriceRow(28, PricingSeedData.VipPlanId, PricingConstants.DefaultCountryCode, PricingConstants.DefaultCurrency, 240m, 320m),
    ];

    private static object PriceRow(
        int sequence,
        Guid planId,
        string countryCode,
        string currency,
        decimal amount,
        decimal? regularAmount) => new
        {
            Id = new Guid($"20000000-0000-4000-8000-{sequence:D12}"),
            PlanId = planId,
            CountryCode = countryCode,
            Currency = currency,
            Amount = amount,
            RegularAmount = regularAmount,
            IsActive = true,
            CreatedAtUtc = PricingSeedData.SeedTimestampUtc,
            UpdatedAtUtc = PricingSeedData.SeedTimestampUtc
        };
}

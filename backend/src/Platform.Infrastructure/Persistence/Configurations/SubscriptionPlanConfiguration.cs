using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Platform.Infrastructure.Pricing.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Pricing;

namespace Platform.Infrastructure.Persistence.Configurations;

internal static class PricingSeedData
{
    public static readonly DateTime SeedTimestampUtc = new(2026, 12, 21, 0, 0, 0, DateTimeKind.Utc);

    public static readonly Guid StarterPlanId = new("10000000-0000-4000-8000-000000000001");
    public static readonly Guid GrowthPlanId = new("10000000-0000-4000-8000-000000000002");
    public static readonly Guid EnterprisePlanId = new("10000000-0000-4000-8000-000000000003");
    public static readonly Guid FreePlanId = new("10000000-0000-4000-8000-000000000004");
    public static readonly Guid ProPlanId = new("10000000-0000-4000-8000-000000000005");
    public static readonly Guid BusinessPlanId = new("10000000-0000-4000-8000-000000000006");
    public static readonly Guid VipPlanId = new("10000000-0000-4000-8000-000000000007");
}

public sealed class SubscriptionPlanConfiguration(bool isSqlServer) : IEntityTypeConfiguration<SubscriptionPlan>
{
    public void Configure(EntityTypeBuilder<SubscriptionPlan> entity)
    {
        entity.ToTable("SubscriptionPlans", isSqlServer ? "adm" : null);
        entity.HasKey(x => x.Id);

        entity.Property(x => x.Code)
            .HasMaxLength(PricingConstants.PlanCodeMaxLength)
            .IsRequired();
        entity.Property(x => x.Audience).IsRequired();
        entity.Property(x => x.DisplayNameEn).HasMaxLength(100).IsRequired();
        entity.Property(x => x.DisplayNameAr).HasMaxLength(100).IsRequired();
        entity.Property(x => x.StartsAt).IsRequired();
        entity.Property(x => x.IsHighlighted).IsRequired();
        entity.Property(x => x.DisplayOrder).IsRequired();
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

        entity.HasIndex(x => x.Code)
            .IsUnique()
            .HasDatabaseName("UQ_SubscriptionPlans_Code");

        entity.HasIndex(x => new { x.Audience, x.IsActive, x.DisplayOrder })
            .HasDatabaseName("IX_SubscriptionPlans_Audience_IsActive_DisplayOrder");

        entity.HasData(
            PlanRow(PricingSeedData.StarterPlanId, "starter", CompanyType.Developer, "Starter", "بداية", startsAt: false, isHighlighted: false, displayOrder: 1),
            PlanRow(PricingSeedData.GrowthPlanId, "growth", CompanyType.Developer, "Growth", "نمو", startsAt: false, isHighlighted: true, displayOrder: 2),
            PlanRow(PricingSeedData.EnterprisePlanId, "enterprise", CompanyType.Developer, "Enterprise", "كبار المطورين", startsAt: true, isHighlighted: false, displayOrder: 3),
            PlanRow(PricingSeedData.FreePlanId, "free", CompanyType.Brokerage, "Free", "مجانية", startsAt: false, isHighlighted: false, displayOrder: 1),
            PlanRow(PricingSeedData.ProPlanId, "pro", CompanyType.Brokerage, "Pro", "برو", startsAt: false, isHighlighted: false, displayOrder: 2),
            PlanRow(PricingSeedData.BusinessPlanId, "business", CompanyType.Brokerage, "Business", "بيزنس", startsAt: false, isHighlighted: false, displayOrder: 3),
            PlanRow(PricingSeedData.VipPlanId, "vip", CompanyType.Brokerage, "VIP", "VIP", startsAt: false, isHighlighted: true, displayOrder: 4));
    }

    private static object PlanRow(
        Guid id,
        string code,
        CompanyType audience,
        string nameEn,
        string nameAr,
        bool startsAt,
        bool isHighlighted,
        int displayOrder) => new
        {
            Id = id,
            Code = code,
            Audience = audience,
            DisplayNameEn = nameEn,
            DisplayNameAr = nameAr,
            StartsAt = startsAt,
            IsHighlighted = isHighlighted,
            DisplayOrder = displayOrder,
            IsActive = true,
            CreatedAtUtc = PricingSeedData.SeedTimestampUtc,
            UpdatedAtUtc = PricingSeedData.SeedTimestampUtc
        };
}

using Platform.Shared.Entities;

namespace Platform.Modules.Catalog.Domain;

public sealed record UnitOfferDetails(
    string Title,
    string? Description,
    decimal? DiscountPercent,
    decimal? DiscountAmount,
    decimal? OfferPrice,
    DateTime StartsAtUtc,
    DateTime? EndsAtUtc);

/// <summary>A developer-controlled promotional offer on a project or specific unit.</summary>
public sealed class UnitOffer : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public Guid ProjectId { get; private set; }
    public Guid? UnitId { get; private set; }
    public string Title { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public decimal? DiscountPercent { get; private set; }
    public decimal? DiscountAmount { get; private set; }
    public decimal? OfferPrice { get; private set; }
    public DateTime StartsAtUtc { get; private set; }
    public DateTime? EndsAtUtc { get; private set; }
    public bool IsActive { get; private set; } = true;

    private UnitOffer() { }

    public static UnitOffer Create(Guid tenantId, Guid projectId, Guid? unitId, UnitOfferDetails details)
    {
        var offer = new UnitOffer { TenantId = tenantId, ProjectId = projectId, UnitId = unitId, IsActive = true };
        offer.Update(details);
        return offer;
    }

    public void Update(UnitOfferDetails details)
    {
        Title = details.Title.Trim();
        Description = Text.OrNull(details.Description);
        DiscountPercent = details.DiscountPercent;
        DiscountAmount = details.DiscountAmount;
        OfferPrice = details.OfferPrice;
        StartsAtUtc = details.StartsAtUtc;
        EndsAtUtc = details.EndsAtUtc;
    }

    public void Stop() => IsActive = false;
    public void Activate() => IsActive = true;
}

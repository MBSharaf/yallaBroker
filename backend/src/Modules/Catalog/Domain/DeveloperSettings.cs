using Platform.Shared.Entities;

namespace Platform.Modules.Catalog.Domain;

/// <summary>What brokerages read about the developer. The legal name and papers stay in Identity.</summary>
public sealed class CompanyProfile : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public string? About { get; private set; }
    public string? Website { get; private set; }
    public string? Phone { get; private set; }
    public string? Email { get; private set; }

    private CompanyProfile() { }

    public static CompanyProfile Create(Guid tenantId) => new() { TenantId = tenantId };

    public void Update(string? about, string? website, string? phone, string? email)
    {
        About = Text.OrNull(about);
        Website = Text.OrNull(website);
        Phone = Text.OrNull(phone);
        Email = Text.OrNull(email);
    }
}

/// <summary>A brokerage the developer trusts with its VIP-only units. TenantId is the developer.</summary>
public sealed class VipPartner : ITenantOwned
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid TenantId { get; set; }
    public Guid BrokerageTenantId { get; init; }
    public DateTime AddedAtUtc { get; init; }
}

using Platform.Shared.Entities;

namespace Platform.Modules.Brokerage.Domain;

/// <summary>
/// Editable profile details for an approved Brokerage company (schema [brk]).
/// Commercial / VIP flags (IsPlatformVip, Status) are strictly owned by Identity and NEVER writable here.
/// </summary>
public sealed class BrokerageProfile : BaseEntity, ITenantOwned, IHasRowVersion
{
    public Guid TenantId { get; set; }
    public string? About { get; private set; }
    public string? Website { get; private set; }
    public string? Phone { get; private set; }
    public string? Email { get; private set; }
    public string? City { get; private set; }
    public string? Specialization { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private BrokerageProfile() { }

    public static BrokerageProfile Create(Guid tenantId) => new()
    {
        TenantId = tenantId
    };

    public void Update(
        string? about,
        string? website,
        string? phone,
        string? email,
        string? city,
        string? specialization)
    {
        About = Normalize(about, 2000);
        Website = Normalize(website, 300);
        Phone = Normalize(phone, 40);
        Email = Normalize(email, 200);
        City = Normalize(city, 120);
        Specialization = Normalize(specialization, 200);
    }

    private static string? Normalize(string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var trimmed = value.Trim();
        return trimmed.Length <= maxLength ? trimmed : trimmed[..maxLength];
    }
}

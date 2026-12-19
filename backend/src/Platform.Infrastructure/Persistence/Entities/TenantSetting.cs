using Platform.Shared.Entities;

namespace Platform.Infrastructure.Persistence.Entities;

/// <summary>
/// Per-company tenant-scoped setting protected by BOTH EF Core Global Query Filter
/// AND SQL Server Row-Level Security (sec.TenantSettingsRlsPolicy) + ROWVERSION.
/// </summary>
public sealed class TenantSetting : BaseEntity, ITenantOwned, IHasRowVersion
{
    public Guid TenantId { get; set; }
    public string Key { get; private set; } = string.Empty;
    public string Value { get; private set; } = string.Empty;
    public byte[] RowVersion { get; set; } = [];

    private TenantSetting() { }

    public static TenantSetting Create(Guid tenantId, string key, string value)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(key);
        return new TenantSetting
        {
            TenantId = tenantId,
            Key = key.Trim(),
            Value = value.Trim()
        };
    }

    public void UpdateValue(string newValue)
    {
        Value = newValue.Trim();
    }
}

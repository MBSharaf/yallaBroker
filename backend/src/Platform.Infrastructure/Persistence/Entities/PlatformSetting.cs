using Platform.Shared.Entities;

namespace Platform.Infrastructure.Persistence.Entities;

public sealed class PlatformSetting : IHasRowVersion
{
    public string Key { get; private set; } = string.Empty;
    public string Value { get; private set; } = string.Empty;
    public string Description { get; private set; } = string.Empty;
    public DateTime UpdatedAtUtc { get; private set; }
    public Guid? UpdatedByUserId { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    private PlatformSetting() { }

    public static PlatformSetting Create(string key, string value, string description, DateTime utcNow, Guid? updatedBy = null) => new()
    {
        Key = key.Trim(),
        Value = value.Trim(),
        Description = description.Trim(),
        UpdatedAtUtc = utcNow,
        UpdatedByUserId = updatedBy
    };

    public void UpdateValue(string newValue, DateTime utcNow, Guid? updatedBy)
    {
        Value = newValue.Trim();
        UpdatedAtUtc = utcNow;
        UpdatedByUserId = updatedBy;
    }
}

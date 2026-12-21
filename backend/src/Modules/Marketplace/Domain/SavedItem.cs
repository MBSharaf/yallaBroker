using Platform.Shared.Entities;

namespace Platform.Modules.Marketplace.Domain;

public enum SavedTargetKind : byte
{
    Project = 1,
    Unit = 2
}

/// <summary>A project or unit bookmarked by a broker inside their brokerage tenant. Protected by SQL Server RLS.</summary>
public sealed class SavedItem : ITenantOwned
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid TenantId { get; set; }
    public Guid UserId { get; private set; }
    public SavedTargetKind TargetKind { get; private set; }
    public Guid TargetId { get; private set; }
    public DateTime SavedAtUtc { get; private set; }

    private SavedItem() { }

    public static SavedItem Create(Guid brokerageTenantId, Guid userId, SavedTargetKind targetKind, Guid targetId, DateTime utcNow)
        => new()
        {
            TenantId = brokerageTenantId,
            UserId = userId,
            TargetKind = targetKind,
            TargetId = targetId,
            SavedAtUtc = utcNow
        };
}

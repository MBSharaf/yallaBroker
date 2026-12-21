using Platform.Shared.Entities;

namespace Platform.Modules.Notifications.Domain;

/// <summary>
/// Tracks a brokerage user's follow relationship with an approved real estate developer.
/// Protected by EF Core Global Query Filter + SQL Server RLS (TenantId + UserId).
/// </summary>
public sealed class DeveloperFollow : ITenantOwned
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid TenantId { get; set; }
    public Guid UserId { get; private set; }
    public Guid DeveloperTenantId { get; private set; }
    public DateTime CreatedAtUtc { get; private set; }

    private DeveloperFollow() { }

    public static DeveloperFollow Create(Guid tenantId, Guid userId, Guid developerTenantId, DateTime utcNow) => new()
    {
        Id = Guid.CreateVersion7(),
        TenantId = tenantId,
        UserId = userId,
        DeveloperTenantId = developerTenantId,
        CreatedAtUtc = utcNow
    };
}

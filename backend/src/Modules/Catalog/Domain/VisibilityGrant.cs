using Platform.Shared.Entities;

namespace Platform.Modules.Catalog.Domain;

public enum VisibilityTargetKind : byte
{
    Project = 1,
    Unit = 2
}

/// <summary>
/// Explicit per-project or per-unit grant to a specific brokerage (in addition to global DeveloperPrivateVipPartners).
/// Enforced natively inside SQL Server RLS policy [sec].[CatalogIsolationPolicy].
/// </summary>
public sealed class VisibilityGrant : ITenantOwned
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid TenantId { get; set; }
    public VisibilityTargetKind TargetKind { get; init; }
    public Guid TargetId { get; init; }
    public Guid BrokerageTenantId { get; init; }
    public DateTime GrantedAtUtc { get; init; }
}

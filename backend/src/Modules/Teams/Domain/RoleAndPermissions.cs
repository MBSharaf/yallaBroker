using Platform.Shared.Abstractions;
using Platform.Shared.Entities;

namespace Platform.Modules.Teams.Domain;

public sealed class Role : BaseEntity, IHasRowVersion
{
    public Guid? TenantId { get; private set; }
    public CompanyType Scope { get; private set; }
    public string Name { get; private set; } = string.Empty;
    public string NormalizedName { get; private set; } = string.Empty;
    public string Description { get; private set; } = string.Empty;
    public bool IsSystemDefault { get; private set; }
    public bool IsOwnerRole { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    public ICollection<RolePermission> RolePermissions { get; private set; } = [];
    public ICollection<MembershipRole> MembershipRoles { get; private set; } = [];

    private Role() { }

    public static Role Create(
        Guid? tenantId,
        CompanyType scope,
        string name,
        string description,
        bool isSystemDefault,
        bool isOwnerRole = false)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        if (scope != CompanyType.Platform && !tenantId.HasValue)
        {
            throw new InvalidOperationException("Company roles must always belong to a specific TenantId.");
        }

        var trimmed = name.Trim();
        return new Role
        {
            TenantId = tenantId,
            Scope = scope,
            Name = trimmed,
            NormalizedName = trimmed.ToUpperInvariant(),
            Description = description?.Trim() ?? string.Empty,
            IsSystemDefault = isSystemDefault,
            IsOwnerRole = isOwnerRole
        };
    }

    public void UpdateDetails(string name, string description)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        var trimmed = name.Trim();
        Name = trimmed;
        NormalizedName = trimmed.ToUpperInvariant();
        Description = description?.Trim() ?? string.Empty;
    }
}

public sealed class RolePermission
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid RoleId { get; private set; }
    public Guid? TenantId { get; private set; }
    public string PermissionKey { get; private set; } = string.Empty;

    public Role? Role { get; private set; }

    private RolePermission() { }

    public static RolePermission Create(Guid roleId, Guid? tenantId, string permissionKey) => new()
    {
        RoleId = roleId,
        TenantId = tenantId,
        PermissionKey = permissionKey.Trim().ToLowerInvariant()
    };
}

public sealed class MembershipRole : ITenantOwned
{
    public Guid Id { get; private set; } = Guid.CreateVersion7();
    public Guid TenantId { get; set; }
    public Guid MembershipId { get; private set; }
    public Guid RoleId { get; private set; }

    public CompanyMembership? Membership { get; private set; }
    public Role? Role { get; private set; }

    private MembershipRole() { }

    public static MembershipRole Create(Guid tenantId, Guid membershipId, Guid roleId) => new()
    {
        TenantId = tenantId,
        MembershipId = membershipId,
        RoleId = roleId
    };
}

public sealed class UserPermissionOverride : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public Guid MembershipId { get; private set; }
    public string PermissionKey { get; private set; } = string.Empty;
    public bool IsGranted { get; private set; }
    public string? Reason { get; private set; }

    public CompanyMembership? Membership { get; private set; }

    private UserPermissionOverride() { }

    public static UserPermissionOverride Create(
        Guid tenantId,
        Guid membershipId,
        string permissionKey,
        bool isGranted,
        string? reason = null) => new()
        {
            TenantId = tenantId,
            MembershipId = membershipId,
            PermissionKey = permissionKey.Trim().ToLowerInvariant(),
            IsGranted = isGranted,
            Reason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim()
        };

    public void Update(bool isGranted, string? reason)
    {
        IsGranted = isGranted;
        Reason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim();
    }
}

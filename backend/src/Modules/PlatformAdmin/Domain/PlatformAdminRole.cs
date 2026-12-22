using Platform.Shared.Entities;

namespace Platform.Modules.PlatformAdmin.Domain;

/// <summary>
/// Customizable Platform Administration role (PART 6 + PART 12).
/// Strictly restricted to PermissionScope.Platform permissions — NEVER holds commercial company keys (BR-06).
/// </summary>
public sealed class PlatformAdminRole : BaseEntity, IHasRowVersion
{
    public string Name { get; private set; } = string.Empty;
    public string NormalizedName { get; private set; } = string.Empty;
    public string Description { get; private set; } = string.Empty;
    public bool IsSystemRole { get; private set; }
    public bool IsSuperAdmin { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    public ICollection<PlatformAdminRolePermission> Permissions { get; private set; } = [];

    private PlatformAdminRole() { }

    public static PlatformAdminRole Create(
        string name,
        string description,
        bool isSystemRole,
        bool isSuperAdmin,
        IEnumerable<string> permissionKeys)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);

        var trimmedName = name.Trim();
        var role = new PlatformAdminRole
        {
            Name = trimmedName,
            NormalizedName = NormalizeKey(trimmedName),
            Description = description?.Trim() ?? string.Empty,
            IsSystemRole = isSystemRole,
            IsSuperAdmin = isSuperAdmin
        };

        foreach (var key in permissionKeys.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            role.Permissions.Add(PlatformAdminRolePermission.Create(role.Id, key));
        }

        return role;
    }

    public void Update(string name, string description, IEnumerable<string> permissionKeys)
    {
        if (IsSuperAdmin)
        {
            throw new InvalidOperationException("The Super Admin system role cannot be modified.");
        }

        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        var trimmedName = name.Trim();
        Name = trimmedName;
        NormalizedName = NormalizeKey(trimmedName);
        Description = description?.Trim() ?? string.Empty;

        Permissions.Clear();
        foreach (var key in permissionKeys.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            Permissions.Add(PlatformAdminRolePermission.Create(Id, key));
        }
    }

    public static string NormalizeKey(string name)
        => name.Replace(" ", string.Empty, StringComparison.Ordinal).Trim().ToUpperInvariant();

    public void SoftDelete(DateTime utcNow, Guid? deletedByUserId)
    {
        IsDeleted = true;
        DeletedAtUtc = utcNow;
        DeletedByUserId = deletedByUserId;
    }
}

public sealed class PlatformAdminRolePermission
{
    public Guid RoleId { get; private set; }
    public string PermissionKey { get; private set; } = string.Empty;

    public PlatformAdminRole? Role { get; private set; }

    private PlatformAdminRolePermission() { }

    public static PlatformAdminRolePermission Create(Guid roleId, string permissionKey)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(permissionKey);
        return new PlatformAdminRolePermission
        {
            RoleId = roleId,
            PermissionKey = permissionKey.Trim().ToLowerInvariant()
        };
    }
}

using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Platform.Modules.PlatformAdmin.Domain;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Modules.PlatformAdmin.Application;

public sealed class PlatformAdminRoleCacheVersion
{
    private long _version = 1;
    public long Current => Volatile.Read(ref _version);
    public void Bump() => Interlocked.Increment(ref _version);
}

public interface IPlatformAdminRoleService
{
    Task<IReadOnlyList<PlatformAdminRoleDto>> ListRolesAsync(CancellationToken ct = default);
    IReadOnlyList<PermissionCatalogItem> GetPlatformPermissionsCatalog();
    Task<Result<PlatformAdminRoleDto>> CreateRoleAsync(SavePlatformAdminRoleRequest request, CancellationToken ct = default);
    Task<Result<PlatformAdminRoleDto>> UpdateRoleAsync(Guid roleId, SavePlatformAdminRoleRequest request, CancellationToken ct = default);
    Task<Result> DeleteRoleAsync(Guid roleId, CancellationToken ct = default);
    Task<PlatformAdminRole?> FindByNameAsync(string roleName, CancellationToken ct = default);
}

public sealed class PlatformAdminRoleService(
    PlatformAdminDbContext db,
    IPlatformAdminStaffBridge staffBridge,
    IMemoryCache cache,
    PlatformAdminRoleCacheVersion cacheVersion,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IPlatformAdminRoleService, IPlatformAdminRolePermissionResolver
{
    private static readonly TimeSpan CacheTtl = TimeSpan.FromMinutes(5);

    public async Task<IReadOnlySet<string>?> ResolvePermissionsAsync(string roleName, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(roleName))
        {
            return null;
        }

        var cacheKey = $"adm:roles:v{cacheVersion.Current}";
        var roleMap = await cache.GetOrCreateAsync(cacheKey, async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = CacheTtl;
            var rows = await db.PlatformAdminRoles.AsNoTracking()
                .Include(r => r.Permissions)
                .Select(r => new
                {
                    r.NormalizedName,
                    r.IsSuperAdmin,
                    Keys = r.Permissions.Select(p => p.PermissionKey).ToList()
                })
                .ToListAsync(cancellationToken);

            var dict = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
            var allPlatform = PlatformPermissions.GetForCompanyType(CompanyType.Platform).Select(x => x.Key).ToList();

            foreach (var row in rows)
            {
                var keys = row.IsSuperAdmin
                    ? allPlatform
                    : row.Keys.Where(k => PlatformPermissions.IsValidForCompanyType(k, CompanyType.Platform)).ToList();
                dict[row.NormalizedName] = keys.ToHashSet(StringComparer.OrdinalIgnoreCase);
            }

            return dict;
        });

        if (roleMap is null || roleMap.Count == 0)
        {
            return null;
        }

        var normalized = PlatformAdminRole.NormalizeKey(roleName);
        return roleMap.TryGetValue(normalized, out var perms) ? perms : null;
    }

    public async Task<IReadOnlyList<PlatformAdminRoleDto>> ListRolesAsync(CancellationToken ct = default)
    {
        var roles = await db.PlatformAdminRoles.AsNoTracking()
            .Include(r => r.Permissions)
            .OrderByDescending(r => r.IsSuperAdmin)
            .ThenByDescending(r => r.IsSystemRole)
            .ThenBy(r => r.Name)
            .ToListAsync(ct);

        var result = new List<PlatformAdminRoleDto>(roles.Count);
        foreach (var role in roles)
        {
            var assignedCount = await staffBridge.CountAdminsInRoleAsync(role.Name, ct);
            var perms = role.IsSuperAdmin
                ? PlatformPermissions.GetForCompanyType(CompanyType.Platform).Select(p => p.Key).ToList()
                : role.Permissions.Select(p => p.PermissionKey).OrderBy(k => k).ToList();

            result.Add(new PlatformAdminRoleDto(
                role.Id,
                role.Name,
                role.Description,
                role.IsSystemRole,
                role.IsSuperAdmin,
                assignedCount,
                perms,
                role.CreatedAtUtc));
        }

        return result;
    }

    public IReadOnlyList<PermissionCatalogItem> GetPlatformPermissionsCatalog()
        => PlatformPermissions.GetForCompanyType(CompanyType.Platform);

    public async Task<Result<PlatformAdminRoleDto>> CreateRoleAsync(SavePlatformAdminRoleRequest request, CancellationToken ct = default)
    {
        var validationError = await ValidateRequestedPermissionsAsync(request.Permissions, ct);
        if (validationError is not null)
        {
            return validationError;
        }

        var normalized = PlatformAdminRole.NormalizeKey(request.Name);
        var exists = await db.PlatformAdminRoles.AsNoTracking()
            .AnyAsync(r => r.NormalizedName == normalized, ct);
        if (exists)
        {
            return PlatformAdminErrors.RoleNameTaken;
        }

        var role = PlatformAdminRole.Create(
            request.Name,
            request.Description,
            isSystemRole: false,
            isSuperAdmin: false,
            request.Permissions);

        db.PlatformAdminRoles.Add(role);
        db.AddAuditEntry(clock, new AuditEntry(
            "PlatformAdminRole.Created",
            nameof(PlatformAdminRole),
            role.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new
            {
                role.Name,
                role.Description,
                Permissions = role.Permissions.Select(p => p.PermissionKey).OrderBy(k => k).ToArray()
            })));

        await db.SaveChangesAsync(ct);
        cacheVersion.Bump();

        return new PlatformAdminRoleDto(
            role.Id,
            role.Name,
            role.Description,
            role.IsSystemRole,
            role.IsSuperAdmin,
            0,
            role.Permissions.Select(p => p.PermissionKey).OrderBy(k => k).ToList(),
            role.CreatedAtUtc);
    }

    public async Task<Result<PlatformAdminRoleDto>> UpdateRoleAsync(Guid roleId, SavePlatformAdminRoleRequest request, CancellationToken ct = default)
    {
        var role = await db.PlatformAdminRoles
            .Include(r => r.Permissions)
            .FirstOrDefaultAsync(r => r.Id == roleId, ct);

        if (role is null)
        {
            return PlatformAdminErrors.RoleNotFound;
        }

        if (role.IsSuperAdmin)
        {
            return PlatformAdminErrors.SuperAdminProtected;
        }

        var validationError = await ValidateRequestedPermissionsAsync(request.Permissions, ct);
        if (validationError is not null)
        {
            return validationError;
        }

        var normalized = PlatformAdminRole.NormalizeKey(request.Name);
        var duplicate = await db.PlatformAdminRoles.AsNoTracking()
            .AnyAsync(r => r.Id != roleId && r.NormalizedName == normalized, ct);
        if (duplicate)
        {
            return PlatformAdminErrors.RoleNameTaken;
        }

        var previousSnapshot = new
        {
            role.Name,
            role.Description,
            Permissions = role.Permissions.Select(p => p.PermissionKey).OrderBy(k => k).ToArray()
        };

        role.Update(request.Name, request.Description, request.Permissions);
        db.AddAuditEntry(clock, new AuditEntry(
            "PlatformAdminRole.Updated",
            nameof(PlatformAdminRole),
            role.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(previousSnapshot),
            NewValuesJson: AuditJson.Serialize(new
            {
                role.Name,
                role.Description,
                Permissions = role.Permissions.Select(p => p.PermissionKey).OrderBy(k => k).ToArray()
            })));

        await db.SaveChangesAsync(ct);
        cacheVersion.Bump();

        var assignedCount = await staffBridge.CountAdminsInRoleAsync(role.Name, ct);
        return new PlatformAdminRoleDto(
            role.Id,
            role.Name,
            role.Description,
            role.IsSystemRole,
            role.IsSuperAdmin,
            assignedCount,
            role.Permissions.Select(p => p.PermissionKey).OrderBy(k => k).ToList(),
            role.CreatedAtUtc);
    }

    public async Task<Result> DeleteRoleAsync(Guid roleId, CancellationToken ct = default)
    {
        var role = await db.PlatformAdminRoles
            .Include(r => r.Permissions)
            .FirstOrDefaultAsync(r => r.Id == roleId, ct);

        if (role is null)
        {
            return Result.Failure(PlatformAdminErrors.RoleNotFound);
        }

        if (role.IsSuperAdmin)
        {
            return Result.Failure(PlatformAdminErrors.SuperAdminProtected);
        }

        if (role.IsSystemRole)
        {
            return Result.Failure(PlatformAdminErrors.SystemRoleProtected);
        }

        var assignedCount = await staffBridge.CountAdminsInRoleAsync(role.Name, ct);
        if (assignedCount > 0)
        {
            return Result.Failure(PlatformAdminErrors.RoleInUse);
        }

        role.SoftDelete(clock.UtcNow, tenantContext.UserId);
        db.AddAuditEntry(clock, new AuditEntry(
            "PlatformAdminRole.Deleted",
            nameof(PlatformAdminRole),
            role.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { role.Name })));

        await db.SaveChangesAsync(ct);
        cacheVersion.Bump();

        return Result.Success();
    }

    public async Task<PlatformAdminRole?> FindByNameAsync(string roleName, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(roleName))
        {
            return null;
        }

        var normalized = PlatformAdminRole.NormalizeKey(roleName);
        return await db.PlatformAdminRoles.AsNoTracking()
            .Include(r => r.Permissions)
            .FirstOrDefaultAsync(r => r.NormalizedName == normalized, ct);
    }

    private async Task<Error?> ValidateRequestedPermissionsAsync(IReadOnlyList<string> requestedKeys, CancellationToken ct)
    {
        // BR-06 Hard Commercial Neutrality Guard: Platform admin roles can ONLY contain Platform-scope keys!
        foreach (var key in requestedKeys)
        {
            if (!PlatformPermissions.IsValidForCompanyType(key, CompanyType.Platform))
            {
                return PlatformAdminErrors.InvalidPlatformPermission;
            }
        }

        // Anti-escalation guard: caller cannot grant permissions they do not hold
        if (tenantContext.UserId is not { } callerId)
        {
            return PlatformAdminErrors.PrivilegeEscalationBlocked;
        }

        var callerStaff = await staffBridge.GetPlatformAdminByIdAsync(callerId, ct);
        if (callerStaff is null)
        {
            return PlatformAdminErrors.PrivilegeEscalationBlocked;
        }

        var callerPerms = await ResolvePermissionsAsync(callerStaff.PlatformRole, ct);
        if (callerPerms is null)
        {
            return PlatformAdminErrors.PrivilegeEscalationBlocked;
        }

        foreach (var key in requestedKeys)
        {
            if (!callerPerms.Contains(key))
            {
                return PlatformAdminErrors.PrivilegeEscalationBlocked;
            }
        }

        return null;
    }
}

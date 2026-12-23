using Platform.Modules.PlatformAdmin.Domain;
using Platform.Modules.PlatformAdmin.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Modules.PlatformAdmin.Application;

public interface IPlatformStaffService
{
    Task<PagedResult<PlatformAdminStaffItem>> ListStaffAsync(string? search, int page, int pageSize, CancellationToken ct = default);
    Task<Result<PlatformAdminStaffItem>> CreateStaffAsync(CreatePlatformAdminRequest request, CancellationToken ct = default);
    Task<Result<PlatformAdminStaffItem>> UpdateStaffRoleAsync(Guid userId, UpdatePlatformAdminRoleRequest request, CancellationToken ct = default);
    Task<Result<PlatformAdminStaffItem>> ResetStaffMfaAsync(Guid userId, CancellationToken ct = default);
    Task<Result<PlatformAdminStaffItem>> SetStaffActiveStatusAsync(Guid userId, SetPlatformAdminStatusRequest request, CancellationToken ct = default);
}

public sealed class PlatformStaffService(
    PlatformAdminDbContext db,
    IPlatformAdminStaffBridge staffBridge,
    IPlatformAdminRoleService roleService,
    IPlatformAdminRolePermissionResolver roleResolver,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IPlatformStaffService
{
    public Task<PagedResult<PlatformAdminStaffItem>> ListStaffAsync(string? search, int page, int pageSize, CancellationToken ct = default)
        => staffBridge.ListPlatformAdminsAsync(search, page, pageSize, ct);

    public async Task<Result<PlatformAdminStaffItem>> CreateStaffAsync(CreatePlatformAdminRequest request, CancellationToken ct = default)
    {
        var role = await roleService.FindByNameAsync(request.PlatformRole, ct);
        if (role is null)
        {
            return PlatformAdminErrors.RoleNotFound;
        }

        var escalationError = await EnsureCallerCanAssignRoleAsync(role, ct);
        if (escalationError is not null)
        {
            return escalationError;
        }

        var created = await staffBridge.CreatePlatformAdminAsync(request.Email, request.FullName, role.Name, request.Password, ct);
        if (created.IsFailure)
        {
            return created.Error;
        }

        db.AddAuditEntry(clock, new AuditEntry(
            "PlatformAdminUser.Created",
            "PlatformAdminUser",
            created.Value.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new
            {
                created.Value.Email,
                created.Value.FullName,
                created.Value.PlatformRole
            })));
        await db.SaveChangesAsync(ct);

        return created;
    }

    public async Task<Result<PlatformAdminStaffItem>> UpdateStaffRoleAsync(
        Guid userId,
        UpdatePlatformAdminRoleRequest request,
        CancellationToken ct = default)
    {
        var existing = await staffBridge.GetPlatformAdminByIdAsync(userId, ct);
        if (existing is null)
        {
            return Error.NotFound("PLATFORM_ADMIN_NOT_FOUND", "Platform administrator account was not found.");
        }

        var targetRole = await roleService.FindByNameAsync(request.PlatformRole, ct);
        if (targetRole is null)
        {
            return PlatformAdminErrors.RoleNotFound;
        }

        var escalationError = await EnsureCallerCanAssignRoleAsync(targetRole, ct);
        if (escalationError is not null)
        {
            return escalationError;
        }

        var wasSuperAdmin = IsSuperAdminName(existing.PlatformRole);
        if (wasSuperAdmin && !targetRole.IsSuperAdmin && existing.IsActive)
        {
            var activeSupers = await staffBridge.CountActiveSuperAdminsAsync(ct);
            if (activeSupers <= 1)
            {
                return PlatformAdminErrors.LastSuperAdminProtected;
            }
        }

        var updated = await staffBridge.UpdatePlatformAdminRoleAsync(userId, targetRole.Name, ct);
        if (updated.IsFailure)
        {
            return updated.Error;
        }

        db.AddAuditEntry(clock, new AuditEntry(
            "PlatformAdminUser.RoleUpdated",
            "PlatformAdminUser",
            userId.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { existing.PlatformRole }),
            NewValuesJson: AuditJson.Serialize(new { updated.Value.PlatformRole })));
        await db.SaveChangesAsync(ct);

        return updated;
    }

    public async Task<Result<PlatformAdminStaffItem>> ResetStaffMfaAsync(Guid userId, CancellationToken ct = default)
    {
        var existing = await staffBridge.GetPlatformAdminByIdAsync(userId, ct);
        if (existing is null)
        {
            return Error.NotFound("PLATFORM_ADMIN_NOT_FOUND", "Platform administrator account was not found.");
        }

        // Nobody weakens their own account, or the account of somebody with more rights.
        if (tenantContext.UserId == userId || await roleService.FindByNameAsync(existing.PlatformRole, ct) is not { } role)
        {
            return PlatformAdminErrors.PrivilegeEscalationBlocked;
        }

        if (await EnsureCallerCanAssignRoleAsync(role, ct) is { } escalationError)
        {
            return escalationError;
        }

        var updated = await staffBridge.ResetPlatformAdminMfaAsync(userId, ct);
        if (updated.IsSuccess)
        {
            db.AddAuditEntry(clock, new AuditEntry("PlatformAdminUser.MfaReset", "PlatformAdminUser", userId.ToString()));
            await db.SaveChangesAsync(ct);
        }

        return updated;
    }

    public async Task<Result<PlatformAdminStaffItem>> SetStaffActiveStatusAsync(
        Guid userId,
        SetPlatformAdminStatusRequest request,
        CancellationToken ct = default)
    {
        var existing = await staffBridge.GetPlatformAdminByIdAsync(userId, ct);
        if (existing is null)
        {
            return Error.NotFound("PLATFORM_ADMIN_NOT_FOUND", "Platform administrator account was not found.");
        }

        if (!request.IsActive)
        {
            if (tenantContext.UserId == userId)
            {
                return PlatformAdminErrors.SelfDeactivationBlocked;
            }

            if (IsSuperAdminName(existing.PlatformRole) && existing.IsActive)
            {
                var activeSupers = await staffBridge.CountActiveSuperAdminsAsync(ct);
                if (activeSupers <= 1)
                {
                    return PlatformAdminErrors.LastSuperAdminProtected;
                }
            }
        }

        var reason = string.IsNullOrWhiteSpace(request.Reason)
            ? (request.IsActive ? "Platform admin reactivated" : "Platform admin deactivated by Super Admin")
            : request.Reason.Trim();

        var updated = await staffBridge.SetPlatformAdminActiveStatusAsync(userId, request.IsActive, reason, ct);
        if (updated.IsFailure)
        {
            return updated.Error;
        }

        db.AddAuditEntry(clock, new AuditEntry(
            request.IsActive ? "PlatformAdminUser.Reactivated" : "PlatformAdminUser.Deactivated",
            "PlatformAdminUser",
            userId.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { existing.IsActive }),
            NewValuesJson: AuditJson.Serialize(new { updated.Value.IsActive, Reason = reason })));
        await db.SaveChangesAsync(ct);

        return updated;
    }

    private async Task<Error?> EnsureCallerCanAssignRoleAsync(PlatformAdminRole targetRole, CancellationToken ct)
    {
        if (tenantContext.UserId is not { } callerId)
        {
            return PlatformAdminErrors.PrivilegeEscalationBlocked;
        }

        var caller = await staffBridge.GetPlatformAdminByIdAsync(callerId, ct);
        if (caller is null)
        {
            return PlatformAdminErrors.PrivilegeEscalationBlocked;
        }

        var callerPerms = await roleResolver.ResolvePermissionsAsync(caller.PlatformRole, ct);
        if (callerPerms is null)
        {
            return PlatformAdminErrors.PrivilegeEscalationBlocked;
        }

        var targetPerms = targetRole.IsSuperAdmin
            ? PlatformPermissions.GetForCompanyType(CompanyType.Platform).Select(p => p.Key)
            : targetRole.Permissions.Select(p => p.PermissionKey);

        foreach (var key in targetPerms)
        {
            if (!callerPerms.Contains(key))
            {
                return PlatformAdminErrors.PrivilegeEscalationBlocked;
            }
        }

        return null;
    }

    private static bool IsSuperAdminName(string? roleName)
        => string.Equals(PlatformAdminRole.NormalizeKey(roleName ?? string.Empty), "SUPERADMIN", StringComparison.OrdinalIgnoreCase);
}

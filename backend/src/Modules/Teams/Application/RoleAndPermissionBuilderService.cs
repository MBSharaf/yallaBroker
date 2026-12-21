using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Modules.Teams.Application;

public interface IRoleBuilderService
{
    Task<Result<IReadOnlyList<RoleDetailDto>>> ListRolesAsync(CancellationToken cancellationToken = default);
    Task<Result<RoleDetailDto>> CreateRoleAsync(CreateRoleRequest request, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result<RoleDetailDto>> UpdateRoleAsync(Guid roleId, UpdateRoleRequest request, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> DeleteRoleAsync(Guid roleId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result<MemberDetailDto>> SetPermissionOverridesAsync(Guid membershipId, SetPermissionOverridesRequest request, string? ipAddress, CancellationToken cancellationToken = default);
}

public sealed class RoleAndPermissionBuilderService(
    TeamsDbContext db,
    TenantContext tenantContext,
    IPermissionEvaluator permissionEvaluator,
    ITeamManagementService teamService,
    IDateTimeProvider clock) : IRoleBuilderService
{
    private const int MaxRolesLimit = 200;

    public async Task<Result<IReadOnlyList<RoleDetailDto>>> ListRolesAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var roles = await db.Roles
            .AsNoTracking()
            .AsSplitQuery()
            .Where(r => r.TenantId == tenantId)
            .OrderByDescending(r => r.IsOwnerRole)
            .ThenBy(r => r.Name)
            .Take(MaxRolesLimit)
            .Select(r => new
            {
                r.Id,
                r.Name,
                r.Description,
                r.Scope,
                r.IsSystemDefault,
                r.IsOwnerRole,
                ActiveMembersCount = r.MembershipRoles.Count(mr =>
                    mr.Membership != null && mr.Membership.Status == MembershipStatus.Active && !mr.Membership.IsDeleted),
                Permissions = r.RolePermissions.Select(rp => rp.PermissionKey).ToList()
            })
            .ToListAsync(cancellationToken);

        var items = roles
            .Select(r => new RoleDetailDto(
                r.Id,
                r.Name,
                r.Description,
                r.Scope,
                r.IsSystemDefault,
                r.IsOwnerRole,
                r.ActiveMembersCount,
                r.Permissions.OrderBy(k => k).ToList()))
            .ToList();

        return Result<IReadOnlyList<RoleDetailDto>>.Success(items);
    }

    public async Task<Result<RoleDetailDto>> CreateRoleAsync(CreateRoleRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var actorUserId = tenantContext.UserId!.Value;
        var companyType = tenantContext.CompanyType;

        var normalizedName = request.Name.Trim().ToUpperInvariant();
        if (await db.Roles.AsNoTracking().AnyAsync(r => r.TenantId == tenantId && r.NormalizedName == normalizedName, cancellationToken))
        {
            return Result<RoleDetailDto>.Failure(Error.Conflict("DUPLICATE_ROLE_NAME", "A role with this name already exists in your company."));
        }

        var distinctKeys = request.Permissions
            .Where(k => !string.IsNullOrWhiteSpace(k))
            .Select(k => k.Trim().ToLowerInvariant())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        var validationError = await ValidateRequestedPermissionsAsync(actorUserId, tenantId, companyType, distinctKeys, "Role:Create", ipAddress, cancellationToken);
        if (validationError is not null)
        {
            return Result<RoleDetailDto>.Failure(validationError);
        }

        var role = Role.Create(tenantId, companyType, request.Name, request.Description, isSystemDefault: false, isOwnerRole: false);
        db.Roles.Add(role);
        foreach (var key in distinctKeys)
        {
            db.RolePermissions.Add(RolePermission.Create(role.Id, tenantId, key));
        }

        db.AddAuditEntry(clock, new AuditEntry("ROLE_CREATED", "Role", role.Id.ToString(), null, AuditJson.Serialize(new { name = role.Name, permissionsCount = distinctKeys.Count }), AuditOperationResult.Success, ipAddress, tenantId));
        await db.SaveChangesAsync(cancellationToken);

        return Result<RoleDetailDto>.Success(new RoleDetailDto(role.Id, role.Name, role.Description, role.Scope, role.IsSystemDefault, role.IsOwnerRole, 0, distinctKeys));
    }

    public async Task<Result<RoleDetailDto>> UpdateRoleAsync(Guid roleId, UpdateRoleRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var actorUserId = tenantContext.UserId!.Value;
        var companyType = tenantContext.CompanyType;

        var role = await db.Roles
            .Include(r => r.RolePermissions)
            .FirstOrDefaultAsync(r => r.Id == roleId && r.TenantId == tenantId, cancellationToken);

        if (role is null)
        {
            return Result<RoleDetailDto>.Failure(Error.NotFound("ROLE_NOT_FOUND", "Role not found."));
        }

        var actorEffective = await permissionEvaluator.GetEffectivePermissionsAsync(actorUserId, tenantId, tenantContext.ActorType, companyType, cancellationToken);
        if (role.IsOwnerRole && (actorEffective is null || !actorEffective.IsCompanyOwner))
        {
            return Result<RoleDetailDto>.Failure(Error.Forbidden("CANNOT_MODIFY_OWNER_ROLE", "Only a Company Owner may modify the Company Owner role."));
        }

        if (actorEffective is null || role.RolePermissions.Any(rp => !actorEffective.Has(rp.PermissionKey)))
        {
            return Result<RoleDetailDto>.Failure(Error.Forbidden("ROLE_ABOVE_YOUR_PERMISSIONS", "You cannot change a role that holds permissions you do not have."));
        }

        var normalizedName = request.Name.Trim().ToUpperInvariant();
        if (await db.Roles.AsNoTracking().AnyAsync(r => r.TenantId == tenantId && r.NormalizedName == normalizedName && r.Id != role.Id, cancellationToken))
        {
            return Result<RoleDetailDto>.Failure(Error.Conflict("DUPLICATE_ROLE_NAME", "Another role with this name already exists."));
        }

        var distinctKeys = request.Permissions
            .Where(k => !string.IsNullOrWhiteSpace(k))
            .Select(k => k.Trim().ToLowerInvariant())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (role.IsOwnerRole &&
            (!distinctKeys.Contains(PlatformPermissions.Roles.AssignPermissions) ||
             !distinctKeys.Contains(PlatformPermissions.Team.View)))
        {
            return Result<RoleDetailDto>.Failure(Error.Validation("OWNER_ROLE_CORE_PERMISSIONS_REQUIRED", "Company Owner role must retain core team and role administration permissions."));
        }

        var validationError = await ValidateRequestedPermissionsAsync(actorUserId, tenantId, companyType, distinctKeys, $"Role:{role.Id}", ipAddress, cancellationToken);
        if (validationError is not null)
        {
            return Result<RoleDetailDto>.Failure(validationError);
        }

        role.UpdateDetails(request.Name, request.Description);
        db.RolePermissions.RemoveRange(role.RolePermissions);
        foreach (var key in distinctKeys)
        {
            db.RolePermissions.Add(RolePermission.Create(role.Id, tenantId, key));
        }

        db.AddAuditEntry(clock, new AuditEntry("ROLE_UPDATED", "Role", role.Id.ToString(), null, AuditJson.Serialize(new { name = role.Name, permissionsCount = distinctKeys.Count }), AuditOperationResult.Success, ipAddress, tenantId));
        await db.SaveChangesAsync(cancellationToken);

        var activeCount = await db.MembershipRoles
            .AsNoTracking()
            .CountAsync(
                mr => mr.RoleId == role.Id && mr.Membership != null && mr.Membership.Status == MembershipStatus.Active && !mr.Membership.IsDeleted,
                cancellationToken);
        return Result<RoleDetailDto>.Success(new RoleDetailDto(role.Id, role.Name, role.Description, role.Scope, role.IsSystemDefault, role.IsOwnerRole, activeCount, distinctKeys));
    }

    public async Task<Result> DeleteRoleAsync(Guid roleId, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var role = await db.Roles
            .FirstOrDefaultAsync(r => r.Id == roleId && r.TenantId == tenantId, cancellationToken);

        if (role is null)
        {
            return Result.Failure(Error.NotFound("ROLE_NOT_FOUND", "Role not found."));
        }

        if (role.IsOwnerRole)
        {
            return Result.Failure(Error.Conflict("OWNER_ROLE_PROTECTED", "The Company Owner role cannot be deleted."));
        }

        var activeAssignees = await db.MembershipRoles
            .AsNoTracking()
            .CountAsync(
                mr => mr.RoleId == role.Id && mr.Membership != null && mr.Membership.Status == MembershipStatus.Active && !mr.Membership.IsDeleted,
                cancellationToken);
        if (activeAssignees > 0)
        {
            return Result.Failure(Error.Conflict("ROLE_IN_USE", $"Cannot delete role '{role.Name}' because {activeAssignees} active employee(s) are assigned to it."));
        }

        db.Roles.Remove(role);
        db.AddAuditEntry(clock, new AuditEntry("ROLE_DELETED", "Role", role.Id.ToString(), AuditJson.Serialize(new { name = role.Name }), null, AuditOperationResult.Success, ipAddress, tenantId));
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result<MemberDetailDto>> SetPermissionOverridesAsync(
        Guid membershipId,
        SetPermissionOverridesRequest request,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var actorUserId = tenantContext.UserId!.Value;
        var companyType = tenantContext.CompanyType;

        var member = await db.CompanyMemberships
            .Include(m => m.PermissionOverrides)
            .FirstOrDefaultAsync(m => m.Id == membershipId && m.TenantId == tenantId, cancellationToken);

        if (member is null)
        {
            return Result<MemberDetailDto>.Failure(Error.NotFound("MEMBER_NOT_FOUND", "Employee not found."));
        }

        var actorEffective = await permissionEvaluator.GetEffectivePermissionsAsync(actorUserId, tenantId, tenantContext.ActorType, companyType, cancellationToken);
        if (actorEffective is null)
        {
            return Result<MemberDetailDto>.Failure(Error.Forbidden("FORBIDDEN", "Actor permissions could not be verified."));
        }

        if (member.IsCompanyOwner && !actorEffective.IsCompanyOwner)
        {
            return Result<MemberDetailDto>.Failure(Error.Forbidden("CANNOT_MODIFY_COMPANY_OWNER", "Only a Company Owner may override permissions on a Company Owner."));
        }

        // Prevent self-escalation via overrides
        var grants = request.Overrides.Where(o => o.IsGranted).Select(o => o.PermissionKey.Trim().ToLowerInvariant()).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (member.UserId == actorUserId && grants.Any(k => !actorEffective.Has(k)))
        {
            db.AddAuditEntry(clock, new AuditEntry("SECURITY_PRIVILEGE_ESCALATION_BLOCKED", "CompanyMembership", member.Id.ToString(), null, AuditJson.Serialize(new { reason = "SELF_ESCALATION" }), AuditOperationResult.Denied, ipAddress, tenantId));
            await db.SaveChangesAsync(cancellationToken);
            return Result<MemberDetailDto>.Failure(Error.Forbidden("PRIVILEGE_ESCALATION_BLOCKED", "You cannot grant yourself permissions you do not possess."));
        }

        // Dropping a deny gives the permission back, so it needs the same authority as granting it.
        var requestedKeys = request.Overrides.Select(o => o.PermissionKey.Trim()).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var liftedDeny = member.PermissionOverrides.FirstOrDefault(o =>
            !o.IsDeleted && !o.IsGranted && !requestedKeys.Contains(o.PermissionKey) && !actorEffective.Has(o.PermissionKey));
        if (liftedDeny is not null)
        {
            db.AddAuditEntry(clock, new AuditEntry("SECURITY_PRIVILEGE_ESCALATION_BLOCKED", "CompanyMembership", member.Id.ToString(), null, AuditJson.Serialize(new { attemptedDenyRemoval = liftedDeny.PermissionKey }), AuditOperationResult.Denied, ipAddress, tenantId));
            await db.SaveChangesAsync(cancellationToken);
            return Result<MemberDetailDto>.Failure(Error.Forbidden("PRIVILEGE_ESCALATION_BLOCKED", $"You cannot restore permission '{liftedDeny.PermissionKey}' because you do not hold it yourself."));
        }

        // Validate every key is valid for companyType AND every Grant is held by Actor (BR-04)
        foreach (var ov in request.Overrides)
        {
            var key = ov.PermissionKey.Trim().ToLowerInvariant();
            if (!PlatformPermissions.IsValidForCompanyType(key, companyType))
            {
                return Result<MemberDetailDto>.Failure(Error.Validation("INVALID_PERMISSION_KEY", $"Permission '{key}' is not valid for a {companyType} company."));
            }

            if (ov.IsGranted && !actorEffective.Has(key))
            {
                db.AddAuditEntry(clock, new AuditEntry("SECURITY_PRIVILEGE_ESCALATION_BLOCKED", "CompanyMembership", member.Id.ToString(), null, AuditJson.Serialize(new { attemptedGrant = key }), AuditOperationResult.Denied, ipAddress, tenantId));
                await db.SaveChangesAsync(cancellationToken);
                return Result<MemberDetailDto>.Failure(Error.Forbidden("PRIVILEGE_ESCALATION_BLOCKED", $"You cannot grant permission '{key}' because you do not hold it yourself."));
            }
        }

        // Upsert overrides cleanly (deduplicated by PermissionKey)
        var requestedMap = request.Overrides
            .GroupBy(o => o.PermissionKey.Trim().ToLowerInvariant(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Last(), StringComparer.OrdinalIgnoreCase);

        foreach (var existing in member.PermissionOverrides.Where(o => !o.IsDeleted).ToList())
        {
            if (requestedMap.TryGetValue(existing.PermissionKey, out var incoming))
            {
                existing.Update(incoming.IsGranted, incoming.Reason);
                requestedMap.Remove(existing.PermissionKey);
            }
            else
            {
                db.UserPermissionOverrides.Remove(existing); // Soft-deleted via interceptor
            }
        }

        foreach (var remaining in requestedMap.Values)
        {
            db.UserPermissionOverrides.Add(UserPermissionOverride.Create(
                tenantId,
                member.Id,
                remaining.PermissionKey,
                remaining.IsGranted,
                remaining.Reason));
        }

        db.ActivityLogs.Add(ActivityLog.Create(tenantId, actorUserId, ActorType.CompanyEmployee, "PERMISSION_OVERRIDES_UPDATED", "CompanyMembership", member.Id.ToString(), $"Updated individual permission overrides for {member.FullName}.", clock.UtcNow));
        db.AddAuditEntry(clock, new AuditEntry("TEAM_MEMBER_PERMISSION_OVERRIDES_UPDATED", "CompanyMembership", member.Id.ToString(), null, AuditJson.Serialize(new { overridesCount = request.Overrides.Count }), AuditOperationResult.Success, ipAddress, tenantId));

        await db.SaveChangesAsync(cancellationToken);
        return await teamService.GetMemberDetailAsync(member.Id, cancellationToken);
    }

    private async Task<Error?> ValidateRequestedPermissionsAsync(
        Guid actorUserId,
        Guid tenantId,
        CompanyType companyType,
        IReadOnlyList<string> permissionKeys,
        string auditTarget,
        string? ipAddress,
        CancellationToken cancellationToken)
    {
        foreach (var key in permissionKeys)
        {
            if (!PlatformPermissions.IsValidForCompanyType(key, companyType))
            {
                return Error.Validation("INVALID_PERMISSION_KEY", $"Permission '{key}' is not valid for a {companyType} company.");
            }
        }

        var actorEffective = await permissionEvaluator.GetEffectivePermissionsAsync(actorUserId, tenantId, tenantContext.ActorType, companyType, cancellationToken);
        if (actorEffective is null)
        {
            return Error.Forbidden("FORBIDDEN", "Actor permissions could not be verified.");
        }

        var unauthorized = permissionKeys.Where(k => !actorEffective.Has(k)).ToList();
        if (unauthorized.Count > 0)
        {
            db.AddAuditEntry(clock, new AuditEntry("SECURITY_PRIVILEGE_ESCALATION_BLOCKED", "Role", auditTarget, null, AuditJson.Serialize(new { attemptedPermissions = unauthorized }), AuditOperationResult.Denied, ipAddress, tenantId));
            await db.SaveChangesAsync(cancellationToken);
            return Error.Forbidden("PRIVILEGE_ESCALATION_BLOCKED", $"Cannot assign permissions you do not hold: {string.Join(", ", unauthorized)}.");
        }

        return null;
    }
}

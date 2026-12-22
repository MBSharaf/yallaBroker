using Platform.Shared.Abstractions;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Shared.Contracts;

public sealed record EffectivePermissionSet(
    Guid UserId,
    Guid? TenantId,
    ActorType ActorType,
    CompanyType CompanyType,
    DataScope DataScope,
    Guid? TeamId,
    bool IsCompanyOwner,
    IReadOnlySet<string> Permissions)
{
    public bool Has(string permissionKey) => Permissions.Contains(permissionKey);
}

public interface IPermissionEvaluator
{
    Task<EffectivePermissionSet?> GetEffectivePermissionsAsync(
        Guid userId,
        Guid? tenantId,
        ActorType actorType,
        CompanyType companyType,
        CancellationToken cancellationToken = default);

    Task<bool> HasPermissionAsync(
        Guid userId,
        Guid? tenantId,
        ActorType actorType,
        CompanyType companyType,
        string permissionKey,
        CancellationToken cancellationToken = default);
}

public static class PermissionEvaluatorExtensions
{
    /// <summary>True when the caller of this request holds the permission.</summary>
    public static async Task<bool> HasPermissionAsync(
        this IPermissionEvaluator evaluator,
        ITenantContext caller,
        string permissionKey,
        CancellationToken cancellationToken = default)
        => caller.UserId is { } userId
            && await evaluator.HasPermissionAsync(
                userId, caller.TenantId, caller.ActorType, caller.CompanyType, permissionKey, cancellationToken);
}

/// <summary>
/// Cross-module contract allowing Identity to trigger default role + owner membership creation
/// inside the Teams module upon company registration without circular dependencies.
/// </summary>
public interface ICompanyWorkspaceProvisioner
{
    Task ProvisionCompanyDefaultsAsync(
        Guid companyId,
        CompanyType companyType,
        Guid ownerUserId,
        string ownerFullName,
        string ownerEmail,
        string? ownerPhoneNumber,
        CancellationToken cancellationToken = default);
}

public sealed record CreatedEmployeeUser(Guid UserId, string Email, string FullName);

/// <summary>
/// Cross-module contract allowing Teams to create invited employee accounts and immediately
/// revoke Web/Mobile sessions on deactivation, deletion, or critical permission changes.
/// </summary>
public interface IUserAccountBridge
{
    /// <returns>The role of an active platform administrator, or null.</returns>
    Task<string?> GetPlatformRoleAsync(Guid userId, CancellationToken cancellationToken = default);

    Task<bool> EmailExistsAsync(string email, CancellationToken cancellationToken = default);

    Task<Result<CreatedEmployeeUser>> CreateInvitedEmployeeUserAsync(
        Guid companyId,
        string email,
        string fullName,
        string? phoneNumber,
        string plainPassword,
        CancellationToken cancellationToken = default);

    Task DeactivateUserAndRevokeAllSessionsAsync(
        Guid userId,
        string reason,
        CancellationToken cancellationToken = default);

    Task ReactivateUserAsync(Guid userId, CancellationToken cancellationToken = default);

    Task SoftDeleteUserAndRevokeAllSessionsAsync(
        Guid userId,
        Guid? deletedByUserId,
        string reason,
        CancellationToken cancellationToken = default);

    Task RotateSecurityStampAsync(Guid userId, CancellationToken cancellationToken = default);
}

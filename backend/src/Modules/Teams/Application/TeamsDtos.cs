using Platform.Modules.Teams.Domain;
using Platform.Shared.Abstractions;
using Platform.Shared.Security;

namespace Platform.Modules.Teams.Application;

// --- Teams / Sub-Groups ---
public sealed record TeamGroupDto(Guid Id, string Name, string? Description, Guid? LeaderMembershipId, int MembersCount, DateTime CreatedAtUtc);
public sealed record CreateTeamGroupRequest(string Name, string? Description = null, Guid? LeaderMembershipId = null);
public sealed record UpdateTeamGroupRequest(string Name, string? Description = null, Guid? LeaderMembershipId = null);

// --- Members ---
public sealed record RoleSummaryDto(Guid Id, string Name, bool IsSystemDefault, bool IsOwnerRole);

public sealed record PermissionOverrideDto(string PermissionKey, bool IsGranted, string? Reason);

public sealed record MemberListItemDto(
    Guid MembershipId,
    Guid UserId,
    string Email,
    string FullName,
    string? PhoneNumber,
    string JobTitle,
    Guid? TeamId,
    string? TeamName,
    DataScope DataScope,
    bool IsCompanyOwner,
    MembershipStatus Status,
    DateTime JoinedAtUtc,
    IReadOnlyList<RoleSummaryDto> Roles);

public sealed record MemberDetailDto(
    Guid MembershipId,
    Guid UserId,
    string Email,
    string FullName,
    string? PhoneNumber,
    string JobTitle,
    Guid? TeamId,
    string? TeamName,
    DataScope DataScope,
    bool IsCompanyOwner,
    MembershipStatus Status,
    DateTime JoinedAtUtc,
    IReadOnlyList<RoleSummaryDto> Roles,
    IReadOnlyList<PermissionOverrideDto> PermissionOverrides,
    IReadOnlyList<string> EffectivePermissions);

public sealed record UpdateMemberRequest(
    string FullName,
    string? PhoneNumber,
    string JobTitle,
    Guid? TeamId,
    DataScope DataScope,
    IReadOnlyList<Guid>? RoleIds = null);

public sealed record EmployeeActivityDto(
    long Id,
    string ActivityType,
    string EntityType,
    string EntityId,
    string Summary,
    string? MetadataJson,
    DateTime OccurredAtUtc);

// --- Invitations ---
public sealed record SendInvitationRequest(
    string Email,
    string FullName,
    string JobTitle,
    Guid RoleId,
    Guid? TeamId = null,
    DataScope DataScope = DataScope.Own);

public sealed record InvitationDto(
    Guid Id,
    string Email,
    string FullName,
    string JobTitle,
    Guid RoleId,
    string RoleName,
    Guid? TeamId,
    DataScope DataScope,
    InvitationStatus Status,
    DateTime ExpiresAtUtc,
    int ResentCount,
    DateTime CreatedAtUtc,
    DateTime? AcceptedAtUtc);

public sealed record InvitationCreatedResult(InvitationDto Invitation, string RawToken);

public sealed record AcceptInvitationRequest(
    string Token,
    string Password,
    string? FullName = null,
    string? PhoneNumber = null);

public sealed record AcceptInvitationResponse(
    Guid CompanyId,
    Guid MembershipId,
    Guid UserId,
    string Email,
    string FullName,
    string JobTitle);

// --- Roles & Permission Builder ---
public sealed record RoleDetailDto(
    Guid Id,
    string Name,
    string Description,
    CompanyType Scope,
    bool IsSystemDefault,
    bool IsOwnerRole,
    int ActiveMembersCount,
    IReadOnlyList<string> Permissions);

public sealed record CreateRoleRequest(
    string Name,
    string Description,
    IReadOnlyList<string> Permissions);

public sealed record UpdateRoleRequest(
    string Name,
    string Description,
    IReadOnlyList<string> Permissions);

public sealed record PermissionOverrideInput(string PermissionKey, bool IsGranted, string? Reason = null);

public sealed record SetPermissionOverridesRequest(IReadOnlyList<PermissionOverrideInput> Overrides);

public sealed record MyPermissionsResponse(
    Guid UserId,
    Guid? TenantId,
    ActorType ActorType,
    CompanyType CompanyType,
    DataScope DataScope,
    Guid? TeamId,
    bool IsCompanyOwner,
    IReadOnlyList<string> EffectivePermissions,
    IReadOnlyList<string> LockedFeatures);

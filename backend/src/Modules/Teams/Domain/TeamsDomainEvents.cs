using Platform.Shared.Auditing;

namespace Platform.Modules.Teams.Domain;

public sealed record EmployeeInvitedDomainEvent(
    Guid EventId,
    Guid TenantId,
    Guid InvitationId,
    string Email,
    string FullName,
    Guid RoleId,
    string ProtectedToken,
    DateTime ExpiresAtUtc,
    DateTime OccurredAtUtc) : IDomainEvent
{
    public string EventType => "teams.employee.invited";
}

public sealed record EmployeeJoinedDomainEvent(
    Guid EventId,
    Guid TenantId,
    Guid MembershipId,
    Guid UserId,
    string Email,
    DateTime OccurredAtUtc) : IDomainEvent
{
    public string EventType => "teams.employee.joined";
}

public sealed record EmployeeLifecycleChangedDomainEvent(
    Guid EventId,
    Guid TenantId,
    Guid MembershipId,
    Guid UserId,
    string Action,
    DateTime OccurredAtUtc) : IDomainEvent
{
    public string EventType => "teams.employee.lifecycle_changed";
}

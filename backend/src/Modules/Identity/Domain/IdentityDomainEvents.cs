using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;

namespace Platform.Modules.Identity.Domain;

public sealed record CompanyRegisteredDomainEvent(
    Guid EventId,
    Guid CompanyId,
    string CompanyName,
    CompanyType CompanyType,
    Guid OwnerUserId,
    string OwnerEmail,
    DateTime OccurredAtUtc) : IDomainEvent
{
    public string EventType => "identity.company.registered";
}

public sealed record CompanyStatusChangedDomainEvent(
    Guid EventId,
    Guid CompanyId,
    string CompanyName,
    CompanyStatus PreviousStatus,
    CompanyStatus NewStatus,
    string? Reason,
    bool AllowResubmission,
    DateTime OccurredAtUtc) : IDomainEvent
{
    public string EventType => "identity.company.status_changed";
}

public sealed record EmailVerificationRequestedDomainEvent(
    Guid EventId,
    Guid UserId,
    string Email,
    Guid TokenId,
    string ProtectedToken,
    DateTime ExpiresAtUtc,
    DateTime OccurredAtUtc) : IDomainEvent
{
    public string EventType => "identity.auth.email_verification_requested";
}

public sealed record PasswordResetRequestedDomainEvent(
    Guid EventId,
    Guid UserId,
    string Email,
    Guid TokenId,
    string ProtectedToken,
    DateTime ExpiresAtUtc,
    DateTime OccurredAtUtc) : IDomainEvent
{
    public string EventType => "identity.auth.password_reset_requested";
}

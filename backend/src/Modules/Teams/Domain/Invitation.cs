using Platform.Shared.Entities;
using Platform.Shared.Security;

namespace Platform.Modules.Teams.Domain;

public enum InvitationStatus : byte
{
    Pending = 1,
    Accepted = 2,
    Cancelled = 3,
    Expired = 4
}

public sealed class Invitation : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public string Email { get; private set; } = string.Empty;
    public string NormalizedEmail { get; private set; } = string.Empty;
    public string FullName { get; private set; } = string.Empty;
    public string JobTitle { get; private set; } = string.Empty;
    public Guid RoleId { get; private set; }
    public Guid? TeamId { get; private set; }
    public DataScope DataScope { get; private set; } = DataScope.Own;
    public string TokenHash { get; private set; } = string.Empty;
    public InvitationStatus Status { get; private set; } = InvitationStatus.Pending;
    public Guid InvitedByUserId { get; private set; }
    public DateTime ExpiresAtUtc { get; private set; }
    public DateTime? AcceptedAtUtc { get; private set; }
    public Guid? AcceptedUserId { get; private set; }
    public int ResentCount { get; private set; }

    public Role? Role { get; private set; }

    private Invitation() { }

    public static Invitation Create(
        Guid tenantId,
        string email,
        string fullName,
        string jobTitle,
        Guid roleId,
        Guid? teamId,
        DataScope dataScope,
        string tokenHash,
        Guid invitedByUserId,
        DateTime expiresAtUtc)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(email);
        ArgumentException.ThrowIfNullOrWhiteSpace(fullName);
        ArgumentException.ThrowIfNullOrWhiteSpace(tokenHash);

        var trimmedEmail = email.Trim();
        return new Invitation
        {
            TenantId = tenantId,
            Email = trimmedEmail.ToLowerInvariant(),
            NormalizedEmail = trimmedEmail.ToUpperInvariant(),
            FullName = fullName.Trim(),
            JobTitle = string.IsNullOrWhiteSpace(jobTitle) ? "Employee" : jobTitle.Trim(),
            RoleId = roleId,
            TeamId = teamId,
            DataScope = dataScope,
            TokenHash = tokenHash,
            Status = InvitationStatus.Pending,
            InvitedByUserId = invitedByUserId,
            ExpiresAtUtc = expiresAtUtc,
            ResentCount = 0
        };
    }

    public bool IsUsable(DateTime utcNow) => Status == InvitationStatus.Pending && ExpiresAtUtc > utcNow;

    public void Resend(string newTokenHash, DateTime newExpiresAtUtc)
    {
        if (Status != InvitationStatus.Pending)
        {
            throw new InvalidOperationException($"Only Pending invitations can be resent (current: '{Status}').");
        }

        TokenHash = newTokenHash;
        ExpiresAtUtc = newExpiresAtUtc;
        ResentCount++;
    }

    public void Cancel()
    {
        if (Status != InvitationStatus.Pending)
        {
            throw new InvalidOperationException($"Only Pending invitations can be cancelled (current: '{Status}').");
        }

        Status = InvitationStatus.Cancelled;
    }

    public void MarkAccepted(Guid acceptedUserId, DateTime utcNow)
    {
        if (Status != InvitationStatus.Pending)
        {
            throw new InvalidOperationException($"Invitation cannot be accepted from status '{Status}'.");
        }

        Status = InvitationStatus.Accepted;
        AcceptedAtUtc = utcNow;
        AcceptedUserId = acceptedUserId;
    }

    public void MarkExpired()
    {
        if (Status == InvitationStatus.Pending)
        {
            Status = InvitationStatus.Expired;
        }
    }
}

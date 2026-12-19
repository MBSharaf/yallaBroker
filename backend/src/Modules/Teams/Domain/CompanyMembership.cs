using Platform.Shared.Entities;
using Platform.Shared.Security;

namespace Platform.Modules.Teams.Domain;

public enum MembershipStatus : byte
{
    Active = 1,
    Deactivated = 2,
    Deleted = 3
}

public sealed class CompanyMembership : BaseEntity, ITenantOwned, IHasRowVersion
{
    public Guid TenantId { get; set; }
    public Guid UserId { get; private set; }
    public string Email { get; private set; } = string.Empty;
    public string FullName { get; private set; } = string.Empty;
    public string? PhoneNumber { get; private set; }
    public string JobTitle { get; private set; } = string.Empty;
    public Guid? TeamId { get; private set; }
    public DataScope DataScope { get; private set; } = DataScope.Own;
    public bool IsCompanyOwner { get; private set; }
    public MembershipStatus Status { get; private set; } = MembershipStatus.Active;
    public DateTime JoinedAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    public TeamGroup? Team { get; private set; }
    public ICollection<MembershipRole> MembershipRoles { get; private set; } = [];
    public ICollection<UserPermissionOverride> PermissionOverrides { get; private set; } = [];

    private CompanyMembership() { }

    public static CompanyMembership Create(
        Guid tenantId,
        Guid userId,
        string email,
        string fullName,
        string? phoneNumber,
        string jobTitle,
        Guid? teamId,
        DataScope dataScope,
        bool isCompanyOwner,
        DateTime joinedAtUtc)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(email);
        ArgumentException.ThrowIfNullOrWhiteSpace(fullName);

        return new CompanyMembership
        {
            TenantId = tenantId,
            UserId = userId,
            Email = email.Trim().ToLowerInvariant(),
            FullName = fullName.Trim(),
            PhoneNumber = string.IsNullOrWhiteSpace(phoneNumber) ? null : phoneNumber.Trim(),
            JobTitle = string.IsNullOrWhiteSpace(jobTitle) ? (isCompanyOwner ? "Company Owner" : "Employee") : jobTitle.Trim(),
            TeamId = teamId,
            DataScope = isCompanyOwner ? DataScope.Company : dataScope,
            IsCompanyOwner = isCompanyOwner,
            Status = MembershipStatus.Active,
            JoinedAtUtc = joinedAtUtc
        };
    }

    public void UpdateDetails(string fullName, string? phoneNumber, string jobTitle, Guid? teamId, DataScope dataScope)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(fullName);
        FullName = fullName.Trim();
        PhoneNumber = string.IsNullOrWhiteSpace(phoneNumber) ? null : phoneNumber.Trim();
        JobTitle = string.IsNullOrWhiteSpace(jobTitle) ? JobTitle : jobTitle.Trim();
        TeamId = teamId;
        DataScope = IsCompanyOwner ? DataScope.Company : dataScope;
    }

    public void SetOwnerFlag(bool isOwner)
    {
        IsCompanyOwner = isOwner;
        if (isOwner)
        {
            DataScope = DataScope.Company;
        }
    }

    public void Deactivate()
    {
        if (Status == MembershipStatus.Deleted)
        {
            throw new InvalidOperationException("Cannot deactivate a deleted employee.");
        }

        Status = MembershipStatus.Deactivated;
    }

    public void Reactivate()
    {
        if (Status != MembershipStatus.Deactivated)
        {
            throw new InvalidOperationException($"Only Deactivated employees can be reactivated (current: '{Status}').");
        }

        Status = MembershipStatus.Active;
    }

    public void MarkDeleted(DateTime utcNow, Guid? deletedByUserId)
    {
        Status = MembershipStatus.Deleted;
        IsDeleted = true;
        DeletedAtUtc = utcNow;
        DeletedByUserId = deletedByUserId;
    }
}

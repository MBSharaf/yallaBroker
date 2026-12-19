using Platform.Shared.Abstractions;
using Platform.Shared.Entities;

namespace Platform.Modules.Identity.Domain;

public enum CompanyStatus : byte
{
    Pending = 1,
    UnderReview = 2,
    Approved = 3,
    Rejected = 4,
    Suspended = 5
}

public sealed class Company : BaseEntity, IHasRowVersion
{
    public string Name { get; private set; } = string.Empty;
    public string LegalName { get; private set; } = string.Empty;
    public CompanyType CompanyType { get; private set; }
    public CompanyStatus Status { get; private set; } = CompanyStatus.Pending;
    public string CountryCode { get; private set; } = "EG";
    public string CommercialRegisterNo { get; private set; } = string.Empty;
    public string TaxCardNo { get; private set; } = string.Empty;
    public string? GoeicRegistryNo { get; private set; }
    public string OfficialEmail { get; private set; } = string.Empty;
    public string PhoneNumber { get; private set; } = string.Empty;
    public string Address { get; private set; } = string.Empty;
    public string ContactPersonName { get; private set; } = string.Empty;
    public string? LogoStorageKey { get; private set; }
    public bool IsPlatformVip { get; private set; }
    public string? RejectionReason { get; private set; }
    public bool AllowResubmission { get; private set; }
    public string? SuspensionReason { get; private set; }
    public DateTime? VerifiedAtUtc { get; private set; }
    public Guid? VerifiedByAdminId { get; private set; }
    public DateTime? SuspendedAtUtc { get; private set; }
    public Guid? SuspendedByAdminId { get; private set; }
    public byte[] RowVersion { get; set; } = [];

    public ICollection<CompanyVerificationDocument> VerificationDocuments { get; private set; } = [];

    private Company() { }

    public static Company Register(
        string name,
        string legalName,
        CompanyType companyType,
        string countryCode,
        string commercialRegisterNo,
        string taxCardNo,
        string? goeicRegistryNo,
        string officialEmail,
        string phoneNumber,
        string address,
        string contactPersonName,
        string? logoStorageKey = null)
    {
        if (companyType is not (CompanyType.Developer or CompanyType.Brokerage))
        {
            throw new InvalidOperationException("BR-01: Only Developer or Brokerage companies may register.");
        }

        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        ArgumentException.ThrowIfNullOrWhiteSpace(legalName);
        ArgumentException.ThrowIfNullOrWhiteSpace(commercialRegisterNo);
        ArgumentException.ThrowIfNullOrWhiteSpace(taxCardNo);
        ArgumentException.ThrowIfNullOrWhiteSpace(officialEmail);
        ArgumentException.ThrowIfNullOrWhiteSpace(phoneNumber);
        ArgumentException.ThrowIfNullOrWhiteSpace(address);
        ArgumentException.ThrowIfNullOrWhiteSpace(contactPersonName);

        return new Company
        {
            Name = name.Trim(),
            LegalName = legalName.Trim(),
            CompanyType = companyType,
            Status = CompanyStatus.Pending,
            CountryCode = string.IsNullOrWhiteSpace(countryCode) ? "EG" : countryCode.Trim().ToUpperInvariant(),
            CommercialRegisterNo = commercialRegisterNo.Trim(),
            TaxCardNo = taxCardNo.Trim(),
            GoeicRegistryNo = string.IsNullOrWhiteSpace(goeicRegistryNo) ? null : goeicRegistryNo.Trim(),
            OfficialEmail = officialEmail.Trim().ToLowerInvariant(),
            PhoneNumber = phoneNumber.Trim(),
            Address = address.Trim(),
            ContactPersonName = contactPersonName.Trim(),
            LogoStorageKey = string.IsNullOrWhiteSpace(logoStorageKey) ? null : logoStorageKey.Trim(),
            IsPlatformVip = false
        };
    }

    public void MarkUnderReview()
    {
        if (Status != CompanyStatus.Pending)
        {
            throw new InvalidOperationException($"Cannot mark company Under Review from status '{Status}'.");
        }

        Status = CompanyStatus.UnderReview;
    }

    public void Approve(Guid adminUserId, DateTime utcNow)
    {
        if (Status is not (CompanyStatus.Pending or CompanyStatus.UnderReview))
        {
            throw new InvalidOperationException($"Cannot approve company from status '{Status}'.");
        }

        Status = CompanyStatus.Approved;
        RejectionReason = null;
        AllowResubmission = false;
        SuspensionReason = null;
        VerifiedAtUtc = utcNow;
        VerifiedByAdminId = adminUserId;
    }

    public void Reject(string reason, bool allowResubmission, Guid adminUserId, DateTime utcNow)
    {
        if (Status is not (CompanyStatus.Pending or CompanyStatus.UnderReview))
        {
            throw new InvalidOperationException($"Cannot reject company from status '{Status}'.");
        }

        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new ArgumentException("Rejection reason is mandatory.", nameof(reason));
        }

        Status = CompanyStatus.Rejected;
        RejectionReason = reason.Trim();
        AllowResubmission = allowResubmission;
        VerifiedAtUtc = utcNow;
        VerifiedByAdminId = adminUserId;
    }

    public void Resubmit(
        string name,
        string legalName,
        string commercialRegisterNo,
        string taxCardNo,
        string? goeicRegistryNo,
        string phoneNumber,
        string address,
        string contactPersonName,
        string? logoStorageKey)
    {
        if (Status != CompanyStatus.Rejected || !AllowResubmission)
        {
            throw new InvalidOperationException("Company is not eligible for resubmission.");
        }

        Name = name.Trim();
        LegalName = legalName.Trim();
        CommercialRegisterNo = commercialRegisterNo.Trim();
        TaxCardNo = taxCardNo.Trim();
        GoeicRegistryNo = string.IsNullOrWhiteSpace(goeicRegistryNo) ? null : goeicRegistryNo.Trim();
        PhoneNumber = phoneNumber.Trim();
        Address = address.Trim();
        ContactPersonName = contactPersonName.Trim();
        LogoStorageKey = string.IsNullOrWhiteSpace(logoStorageKey) ? LogoStorageKey : logoStorageKey.Trim();
        Status = CompanyStatus.Pending;
        RejectionReason = null;
        AllowResubmission = false;
    }

    public void Suspend(string reason, Guid adminUserId, DateTime utcNow)
    {
        if (Status != CompanyStatus.Approved)
        {
            throw new InvalidOperationException($"Only Approved companies can be suspended (current: '{Status}').");
        }

        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new ArgumentException("Suspension reason is mandatory.", nameof(reason));
        }

        Status = CompanyStatus.Suspended;
        SuspensionReason = reason.Trim();
        SuspendedAtUtc = utcNow;
        SuspendedByAdminId = adminUserId;
    }

    public void Reactivate(Guid adminUserId, DateTime utcNow)
    {
        if (Status != CompanyStatus.Suspended)
        {
            throw new InvalidOperationException($"Only Suspended companies can be reactivated (current: '{Status}').");
        }

        Status = CompanyStatus.Approved;
        SuspensionReason = null;
        SuspendedAtUtc = null;
        SuspendedByAdminId = null;
        VerifiedAtUtc = utcNow;
        VerifiedByAdminId = adminUserId;
    }

    public void SetPlatformVip(bool isPlatformVip)
    {
        if (CompanyType != CompanyType.Brokerage)
        {
            throw new InvalidOperationException("Platform VIP status (Dual VIP Early Access) applies exclusively to Brokerage companies.");
        }

        IsPlatformVip = isPlatformVip;
    }
}

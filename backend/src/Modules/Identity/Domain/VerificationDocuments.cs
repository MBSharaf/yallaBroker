using Platform.Shared.Abstractions;
using Platform.Shared.Entities;

namespace Platform.Modules.Identity.Domain;

public sealed class VerificationDocumentRequirement : BaseEntity
{
    public string CountryCode { get; private set; } = "EG";
    public CompanyType CompanyType { get; private set; }
    public string DocumentCode { get; private set; } = string.Empty;
    public string DisplayNameAr { get; private set; } = string.Empty;
    public string DisplayNameEn { get; private set; } = string.Empty;
    public string DescriptionAr { get; private set; } = string.Empty;
    public string DescriptionEn { get; private set; } = string.Empty;
    public bool IsRequired { get; private set; }
    public bool IsActive { get; private set; } = true;
    public int DisplayOrder { get; private set; }
    public string AllowedMimeTypes { get; private set; } = "application/pdf,image/jpeg,image/png,image/webp";
    public long MaxFileSizeBytes { get; private set; } = 10_485_760;

    private VerificationDocumentRequirement() { }

    public static VerificationDocumentRequirement Create(
        string countryCode,
        CompanyType companyType,
        string documentCode,
        string displayNameAr,
        string displayNameEn,
        string descriptionAr,
        string descriptionEn,
        bool isRequired,
        int displayOrder,
        string? allowedMimeTypes = null,
        long maxFileSizeBytes = 10_485_760)
    {
        if (companyType is not (CompanyType.Developer or CompanyType.Brokerage))
        {
            throw new InvalidOperationException("Verification document requirements apply to Developer or Brokerage companies.");
        }

        ArgumentException.ThrowIfNullOrWhiteSpace(documentCode);

        return new VerificationDocumentRequirement
        {
            CountryCode = countryCode.Trim().ToUpperInvariant(),
            CompanyType = companyType,
            DocumentCode = documentCode.Trim().ToUpperInvariant(),
            DisplayNameAr = displayNameAr.Trim(),
            DisplayNameEn = displayNameEn.Trim(),
            DescriptionAr = descriptionAr.Trim(),
            DescriptionEn = descriptionEn.Trim(),
            IsRequired = isRequired,
            IsActive = true,
            DisplayOrder = displayOrder,
            AllowedMimeTypes = string.IsNullOrWhiteSpace(allowedMimeTypes)
                ? "application/pdf,image/jpeg,image/png,image/webp"
                : allowedMimeTypes.Trim(),
            MaxFileSizeBytes = maxFileSizeBytes > 0 ? maxFileSizeBytes : 10_485_760
        };
    }

    public void UpdatePolicy(
        string displayNameAr,
        string displayNameEn,
        string descriptionAr,
        string descriptionEn,
        bool isRequired,
        bool isActive,
        int displayOrder,
        string allowedMimeTypes,
        long maxFileSizeBytes)
    {
        DisplayNameAr = displayNameAr.Trim();
        DisplayNameEn = displayNameEn.Trim();
        DescriptionAr = descriptionAr.Trim();
        DescriptionEn = descriptionEn.Trim();
        IsRequired = isRequired;
        IsActive = isActive;
        DisplayOrder = displayOrder;
        AllowedMimeTypes = allowedMimeTypes.Trim();
        MaxFileSizeBytes = maxFileSizeBytes > 0 ? maxFileSizeBytes : MaxFileSizeBytes;
    }
}

public enum DocumentVerificationStatus : byte
{
    PendingReview = 1,
    Accepted = 2,
    Rejected = 3
}

public sealed class CompanyVerificationDocument : BaseEntity, ITenantOwned
{
    public Guid TenantId { get; set; }
    public Guid CompanyId { get; private set; }
    public Guid RequirementId { get; private set; }
    public string DocumentCode { get; private set; } = string.Empty;
    public string OriginalFileName { get; private set; } = string.Empty;
    public string StorageKey { get; private set; } = string.Empty;
    public string ContentType { get; private set; } = string.Empty;
    public long FileSizeBytes { get; private set; }
    public string? FileSha256 { get; private set; }
    public DocumentVerificationStatus VerificationStatus { get; private set; } = DocumentVerificationStatus.PendingReview;
    public string? ReviewNotes { get; private set; }

    public Company? Company { get; private set; }
    public VerificationDocumentRequirement? Requirement { get; private set; }

    private CompanyVerificationDocument() { }

    public static CompanyVerificationDocument Create(
        Guid companyId,
        Guid requirementId,
        string documentCode,
        string originalFileName,
        string storageKey,
        string contentType,
        long fileSizeBytes,
        string? fileSha256 = null)
    {
        var expectedPrefix = $"tenants/{companyId:N}/verification/";
        if (!storageKey.StartsWith(expectedPrefix, StringComparison.Ordinal))
        {
            throw new InvalidOperationException("Verification document storage key must be strictly scoped to the company tenant path.");
        }

        return new CompanyVerificationDocument
        {
            TenantId = companyId,
            CompanyId = companyId,
            RequirementId = requirementId,
            DocumentCode = documentCode.Trim().ToUpperInvariant(),
            OriginalFileName = originalFileName.Trim(),
            StorageKey = storageKey.Trim(),
            ContentType = contentType.Trim().ToLowerInvariant(),
            FileSizeBytes = fileSizeBytes,
            FileSha256 = string.IsNullOrWhiteSpace(fileSha256) ? null : fileSha256.Trim().ToLowerInvariant(),
            VerificationStatus = DocumentVerificationStatus.PendingReview
        };
    }

    public void SetReviewResult(DocumentVerificationStatus status, string? notes)
    {
        VerificationStatus = status;
        ReviewNotes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
    }
}

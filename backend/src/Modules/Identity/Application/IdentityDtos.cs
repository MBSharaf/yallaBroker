using Platform.Modules.Identity.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Identity.Application;

// ========================
// Onboarding DTOs (Closed — Zero Mass Assignment!)
// ========================

public sealed record VerificationRequirementDto(
    Guid Id,
    string CountryCode,
    CompanyType CompanyType,
    string DocumentCode,
    string DisplayNameAr,
    string DisplayNameEn,
    string DescriptionAr,
    string DescriptionEn,
    bool IsRequired,
    bool IsActive,
    int DisplayOrder,
    string AllowedMimeTypes,
    long MaxFileSizeBytes);

public sealed record RegisterCompanyRequest(
    string CompanyName,
    string LegalName,
    CompanyType CompanyType,
    string CountryCode,
    string CommercialRegisterNo,
    string TaxCardNo,
    string? GoeicRegistryNo,
    string OfficialEmail,
    string PhoneNumber,
    string Address,
    string ContactPersonName,
    string OwnerFullName,
    string OwnerEmail,
    string OwnerPassword,
    string? OwnerPhoneNumber);

public sealed record CompanyRegistrationResponse(
    Guid CompanyId,
    string CompanyName,
    CompanyType CompanyType,
    CompanyStatus Status,
    Guid OwnerUserId,
    string OwnerEmail,
    bool EmailVerificationRequired,
    IReadOnlyList<VerificationRequirementDto> RequiredDocuments);

public sealed record PresignDocumentRequest(
    string DocumentCode,
    string FileName,
    string ContentType,
    long FileSizeBytes);

public sealed record PresignDocumentResponse(
    string DocumentCode,
    Guid RequirementId,
    string StorageKey,
    string UploadUrl,
    string HttpMethod,
    DateTime ExpiresAtUtc,
    IReadOnlyDictionary<string, string> RequiredHeaders);

public sealed record AttachDocumentRequest(
    string DocumentCode,
    string OriginalFileName,
    string StorageKey,
    string ContentType,
    long FileSizeBytes,
    string? FileSha256);

public sealed record UploadedDocumentDto(
    Guid Id,
    string DocumentCode,
    string OriginalFileName,
    string ContentType,
    long FileSizeBytes,
    DocumentVerificationStatus VerificationStatus,
    string? ReviewNotes,
    DateTime UploadedAtUtc,
    string? SignedDownloadUrl = null,
    DateTime? SignedDownloadExpiresAtUtc = null);

public sealed record OnboardingStatusResponse(
    Guid CompanyId,
    string CompanyName,
    string LegalName,
    CompanyType CompanyType,
    CompanyStatus Status,
    string CountryCode,
    string CommercialRegisterNo,
    string TaxCardNo,
    string? GoeicRegistryNo,
    string OfficialEmail,
    string PhoneNumber,
    string Address,
    string ContactPersonName,
    string? RejectionReason,
    bool AllowResubmission,
    string? SuspensionReason,
    bool IsPlatformVip,
    IReadOnlyList<VerificationRequirementDto> Requirements,
    IReadOnlyList<UploadedDocumentDto> UploadedDocuments,
    IReadOnlyList<string> MissingRequiredDocumentCodes);

public sealed record ResubmitCompanyRequest(
    string CompanyName,
    string LegalName,
    string CommercialRegisterNo,
    string TaxCardNo,
    string? GoeicRegistryNo,
    string PhoneNumber,
    string Address,
    string ContactPersonName,
    string? LogoStorageKey);

// ========================
// Dual Authentication & Session DTOs
// ========================

public sealed record LoginRequest(
    string Email,
    string Password,
    string? DeviceName = null,
    string? MfaCode = null);

public sealed record MfaChallengeRequest(
    string MfaChallengeToken,
    string MfaCode,
    string? DeviceName = null);

public sealed record RefreshTokenRequest(string? RefreshToken = null);

public sealed record CurrentUserDto(
    Guid UserId,
    string Email,
    string FullName,
    ActorType ActorType,
    Guid? CompanyId,
    string? CompanyName,
    CompanyType CompanyType,
    CompanyStatus? CompanyStatus,
    bool IsCompanyOwner,
    bool IsPlatformVip,
    string? PlatformRole,
    bool EmailConfirmed,
    bool MfaEnabled,
    bool MustSetUpMfa = false);

public sealed record AuthTokensPayload(
    string AccessToken,
    DateTime AccessTokenExpiresAtUtc,
    string RefreshToken,
    DateTime RefreshTokenExpiresAtUtc,
    string CsrfToken,
    Guid SessionDeviceId,
    CurrentUserDto User);

public sealed record LoginOutcomeResponse(
    bool RequiresMfa,
    string? MfaChallengeToken,
    DateTime? MfaChallengeExpiresAtUtc,
    string ClientPlatform,
    Guid? SessionDeviceId,
    DateTime? AccessTokenExpiresAtUtc,
    string? AccessToken,
    string? RefreshToken,
    DateTime? RefreshTokenExpiresAtUtc,
    CurrentUserDto? User);

public sealed record MfaSetupResponse(
    string ManualEntryKey,
    string ProvisioningUri);

public sealed record MfaVerifyRequest(string Code);

public sealed record MfaDisableRequest(string CurrentPassword, string Code);

public sealed record VerifyEmailRequest(string Token);

public sealed record ForgotPasswordRequest(string Email);

public sealed record ResetPasswordRequest(string Token, string NewPassword);

public sealed record ActiveSessionDto(
    Guid DeviceId,
    string DeviceIdentifier,
    string ClientPlatform,
    string DeviceName,
    string? LastIpAddress,
    DateTime LastSeenAtUtc,
    bool IsCurrentSession);

public sealed record LoginActivityDto(
    long Id,
    string ClientPlatform,
    string? DeviceIdentifier,
    string? IpAddress,
    LoginOutcome Outcome,
    DateTime OccurredAtUtc);

// ========================
// Platform Admin Verification Queue DTOs
// ========================

public sealed record PagedResult<T>(
    IReadOnlyList<T> Items,
    int Page,
    int PageSize,
    int TotalCount,
    bool HasNextPage);

public sealed record AdminCompanyListItemDto(
    Guid Id,
    string Name,
    string LegalName,
    CompanyType CompanyType,
    CompanyStatus Status,
    string CountryCode,
    string CommercialRegisterNo,
    string? GoeicRegistryNo,
    string OfficialEmail,
    bool IsPlatformVip,
    int UploadedDocumentsCount,
    DateTime CreatedAtUtc,
    DateTime? VerifiedAtUtc);

public sealed record AdminCompanyDetailDto(
    Guid Id,
    string Name,
    string LegalName,
    CompanyType CompanyType,
    CompanyStatus Status,
    string CountryCode,
    string CommercialRegisterNo,
    string TaxCardNo,
    string? GoeicRegistryNo,
    string OfficialEmail,
    string PhoneNumber,
    string Address,
    string ContactPersonName,
    bool IsPlatformVip,
    string? RejectionReason,
    bool AllowResubmission,
    string? SuspensionReason,
    DateTime CreatedAtUtc,
    DateTime? VerifiedAtUtc,
    IReadOnlyList<VerificationRequirementDto> Requirements,
    IReadOnlyList<UploadedDocumentDto> Documents,
    IReadOnlyList<string> MissingRequiredDocumentCodes);

public sealed record RejectCompanyRequest(string Reason, bool AllowResubmission = true);

public sealed record SuspendCompanyRequest(string Reason);

public sealed record SetPlatformVipRequest(bool IsPlatformVip);

public sealed record UpsertVerificationRequirementRequest(
    string CountryCode,
    CompanyType CompanyType,
    string DocumentCode,
    string DisplayNameAr,
    string DisplayNameEn,
    string DescriptionAr,
    string DescriptionEn,
    bool IsRequired,
    bool IsActive,
    int DisplayOrder,
    string? AllowedMimeTypes = null,
    long MaxFileSizeBytes = 10_485_760);

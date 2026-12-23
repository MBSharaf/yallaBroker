using Platform.Shared.Security;
using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Identity.Application;

public sealed record RegistrationExecutionResult(
    CompanyRegistrationResponse Response,
    string EmailVerificationRawToken);

public interface IOnboardingService
{
    Task<Result<IReadOnlyList<VerificationRequirementDto>>> GetDocumentRequirementsAsync(
        string countryCode,
        CompanyType companyType,
        CancellationToken cancellationToken = default);

    Task<Result<RegistrationExecutionResult>> RegisterCompanyAsync(
        RegisterCompanyRequest request,
        string? ipAddress,
        CancellationToken cancellationToken = default);

    Task<Result<PresignDocumentResponse>> CreateDocumentPresignAsync(
        Guid companyId,
        Guid callerTenantId,
        PresignDocumentRequest request,
        CancellationToken cancellationToken = default);

    Task<Result<UploadedDocumentDto>> AttachDocumentAsync(
        Guid companyId,
        Guid callerTenantId,
        Guid callerUserId,
        AttachDocumentRequest request,
        string? ipAddress,
        CancellationToken cancellationToken = default);

    Task<Result<OnboardingStatusResponse>> GetMyStatusAsync(
        Guid callerTenantId,
        CancellationToken cancellationToken = default);

    Task<Result<OnboardingStatusResponse>> ResubmitCompanyAsync(
        Guid callerTenantId,
        Guid callerUserId,
        ResubmitCompanyRequest request,
        string? ipAddress,
        CancellationToken cancellationToken = default);
}

public sealed class OnboardingService(
    IdentityDbContext db,
    IPasswordHashingService passwordHasher,
    IDocumentStorage storage,
    ISecretProtector secretProtector,
    IDateTimeProvider clock,
    IOptions<AuthOptions> authOptions,
    ICompanyWorkspaceProvisioner? workspaceProvisioner = null) : IOnboardingService
{
    private readonly AuthOptions _options = authOptions.Value;

    public async Task<Result<IReadOnlyList<VerificationRequirementDto>>> GetDocumentRequirementsAsync(
        string countryCode,
        CompanyType companyType,
        CancellationToken cancellationToken = default)
    {
        if (companyType is not (CompanyType.Developer or CompanyType.Brokerage))
        {
            return Result<IReadOnlyList<VerificationRequirementDto>>.Failure(
                Error.Validation("INVALID_COMPANY_TYPE", "CompanyType must be Developer (1) or Brokerage (2)."));
        }

        var normalizedCountry = string.IsNullOrWhiteSpace(countryCode) ? "EG" : countryCode.Trim().ToUpperInvariant();
        var reqs = await db.VerificationDocumentRequirements
            .AsNoTracking()
            .Where(r => r.CountryCode == normalizedCountry && r.CompanyType == companyType && r.IsActive)
            .OrderBy(r => r.DisplayOrder)
            .Select(RequirementProjection)
            .ToListAsync(cancellationToken);

        return Result<IReadOnlyList<VerificationRequirementDto>>.Success(reqs);
    }

    public async Task<Result<RegistrationExecutionResult>> RegisterCompanyAsync(
        RegisterCompanyRequest request,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        if (request.CompanyType is not (CompanyType.Developer or CompanyType.Brokerage))
        {
            return Result<RegistrationExecutionResult>.Failure(
                Error.Validation("INDIVIDUAL_REGISTRATION_NOT_ALLOWED", "BR-01: Only Developer or Brokerage companies can register on the platform."));
        }

        var utcNow = clock.UtcNow;
        var country = request.CountryCode.Trim().ToUpperInvariant();
        var commercialReg = request.CommercialRegisterNo.Trim();
        var normalizedOwnerEmail = request.OwnerEmail.Trim().ToUpperInvariant();

        var duplicateCompany = await db.Companies
            .AsNoTracking()
            .AnyAsync(c => c.CountryCode == country && c.CommercialRegisterNo == commercialReg, cancellationToken);
        if (duplicateCompany)
        {
            return Result<RegistrationExecutionResult>.Failure(
                Error.Conflict("DUPLICATE_COMMERCIAL_REGISTER", "A company with this Commercial Register number is already registered in this country."));
        }

        var duplicateUser = await db.Users
            .AsNoTracking()
            .AnyAsync(u => u.NormalizedEmail == normalizedOwnerEmail, cancellationToken);
        if (duplicateUser)
        {
            return Result<RegistrationExecutionResult>.Failure(
                Error.Conflict("DUPLICATE_EMAIL", "A user account with this email already exists."));
        }

        var company = Company.Register(
            request.CompanyName,
            request.LegalName,
            request.CompanyType,
            country,
            commercialReg,
            request.TaxCardNo,
            request.GoeicRegistryNo,
            request.OfficialEmail,
            request.PhoneNumber,
            request.Address,
            request.ContactPersonName);

        var ownerPasswordHash = passwordHasher.HashPassword(request.OwnerPassword);
        var owner = User.CreateCompanyOwner(
            company.Id,
            request.OwnerEmail,
            request.OwnerFullName,
            request.OwnerPhoneNumber,
            ownerPasswordHash);

        var rawEmailToken = passwordHasher.GenerateOpaqueToken(32);
        var emailToken = UserActionToken.Create(
            owner.Id,
            company.Id,
            UserActionTokenPurpose.EmailVerification,
            passwordHasher.ComputeSha256Hex(rawEmailToken),
            utcNow,
            utcNow.AddHours(_options.EmailVerificationHours));

        db.Companies.Add(company);
        db.Users.Add(owner);
        db.UserActionTokens.Add(emailToken);

        db.AddAuditEntry(
            clock,
            new AuditEntry(
                "COMPANY_REGISTERED",
                "Company",
                company.Id.ToString(),
                null,
                AuditJson.Serialize(new { companyName = company.Name, companyType = company.CompanyType, status = CompanyStatus.Pending }),
                AuditOperationResult.Success,
                ipAddress,
                company.Id,
                ActorType.CompanyEmployee),
            owner.Id);

        db.AddOutboxEvent(
            new CompanyRegisteredDomainEvent(Guid.CreateVersion7(), company.Id, company.Name, company.CompanyType, owner.Id, owner.Email, utcNow),
            company.Id);

        db.AddOutboxEvent(
            new EmailVerificationRequestedDomainEvent(Guid.CreateVersion7(), owner.Id, owner.Email, emailToken.Id, secretProtector.Protect(rawEmailToken), emailToken.ExpiresAtUtc, utcNow),
            company.Id);

        await db.SaveChangesAsync(cancellationToken);

        if (workspaceProvisioner is not null)
        {
            await workspaceProvisioner.ProvisionCompanyDefaultsAsync(
                company.Id,
                company.CompanyType,
                owner.Id,
                owner.FullName,
                owner.Email,
                owner.PhoneNumber,
                cancellationToken);
        }

        var requiredDocs = await db.VerificationDocumentRequirements
            .AsNoTracking()
            .Where(r => r.CountryCode == country && r.CompanyType == company.CompanyType && r.IsActive)
            .OrderBy(r => r.DisplayOrder)
            .Select(RequirementProjection)
            .ToListAsync(cancellationToken);

        var response = new CompanyRegistrationResponse(
            company.Id,
            company.Name,
            company.CompanyType,
            company.Status,
            owner.Id,
            owner.Email,
            EmailVerificationRequired: true,
            requiredDocs);

        return Result<RegistrationExecutionResult>.Success(new RegistrationExecutionResult(response, rawEmailToken));
    }

    public async Task<Result<PresignDocumentResponse>> CreateDocumentPresignAsync(
        Guid companyId,
        Guid callerTenantId,
        PresignDocumentRequest request,
        CancellationToken cancellationToken = default)
    {
        if (companyId != callerTenantId)
        {
            return Result<PresignDocumentResponse>.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
        }

        var company = await db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == companyId, cancellationToken);
        if (company is null)
        {
            return Result<PresignDocumentResponse>.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
        }

        if (company.Status is not (CompanyStatus.Pending or CompanyStatus.Rejected))
        {
            return Result<PresignDocumentResponse>.Failure(
                Error.Conflict("UPLOAD_NOT_ALLOWED_IN_STATUS", $"Verification documents cannot be uploaded while company status is '{company.Status}'."));
        }

        var docCode = request.DocumentCode.Trim().ToUpperInvariant();
        var requirement = await db.VerificationDocumentRequirements
            .AsNoTracking()
            .FirstOrDefaultAsync(
                r => r.CountryCode == company.CountryCode && r.CompanyType == company.CompanyType && r.DocumentCode == docCode && r.IsActive,
                cancellationToken);

        if (requirement is null)
        {
            return Result<PresignDocumentResponse>.Failure(
                Error.Validation("UNKNOWN_DOCUMENT_CODE", $"Document code '{docCode}' is not configured for {company.CountryCode}/{company.CompanyType}."));
        }

        if (request.FileSizeBytes > requirement.MaxFileSizeBytes)
        {
            return Result<PresignDocumentResponse>.Failure(
                Error.Validation("FILE_TOO_LARGE", $"File size exceeds the maximum allowed limit of {requirement.MaxFileSizeBytes} bytes."));
        }

        var allowedMimes = requirement.AllowedMimeTypes
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (!allowedMimes.Contains(request.ContentType.Trim(), StringComparer.OrdinalIgnoreCase) ||
            !VerificationDocumentFiles.IsSupported(request.ContentType))
        {
            return Result<PresignDocumentResponse>.Failure(
                Error.Validation("UNSUPPORTED_CONTENT_TYPE", $"Content type '{request.ContentType}' is not allowed for this document."));
        }

        var storageKey = VerificationDocumentFiles.NewStorageKey(company.Id, requirement.DocumentCode, request.ContentType);
        var presigned = storage.CreateUploadUrl(storageKey, request.ContentType, clock.UtcNow);

        return Result<PresignDocumentResponse>.Success(new PresignDocumentResponse(
            requirement.DocumentCode,
            requirement.Id,
            presigned.StorageKey,
            presigned.Url,
            presigned.Method,
            presigned.ExpiresAtUtc,
            presigned.RequiredHeaders));
    }

    public async Task<Result<UploadedDocumentDto>> AttachDocumentAsync(
        Guid companyId,
        Guid callerTenantId,
        Guid callerUserId,
        AttachDocumentRequest request,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        if (companyId != callerTenantId)
        {
            return Result<UploadedDocumentDto>.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
        }

        var company = await db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == companyId, cancellationToken);
        if (company is null)
        {
            return Result<UploadedDocumentDto>.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
        }

        if (company.Status is not (CompanyStatus.Pending or CompanyStatus.Rejected))
        {
            return Result<UploadedDocumentDto>.Failure(
                Error.Conflict("UPLOAD_NOT_ALLOWED_IN_STATUS", $"Verification documents cannot be attached while company status is '{company.Status}'."));
        }

        if (!request.StorageKey.StartsWith(VerificationDocumentFiles.CompanyPrefix(company.Id), StringComparison.Ordinal) ||
            request.StorageKey.Contains("..", StringComparison.Ordinal))
        {
            return Result<UploadedDocumentDto>.Failure(
                Error.Forbidden("INVALID_STORAGE_SCOPE", "Document storage key does not belong to this company tenant."));
        }

        var docCode = request.DocumentCode.Trim().ToUpperInvariant();
        var requirement = await db.VerificationDocumentRequirements
            .AsNoTracking()
            .FirstOrDefaultAsync(
                r => r.CountryCode == company.CountryCode && r.CompanyType == company.CompanyType && r.DocumentCode == docCode && r.IsActive,
                cancellationToken);

        if (requirement is null)
        {
            return Result<UploadedDocumentDto>.Failure(
                Error.Validation("UNKNOWN_DOCUMENT_CODE", $"Document code '{docCode}' is not configured."));
        }

        // Trust the stored object, not the request: the client may never have uploaded it.
        var stored = await storage.InspectAsync(request.StorageKey, cancellationToken);
        if (stored is null || stored.SizeBytes == 0)
        {
            return Result<UploadedDocumentDto>.Failure(Error.Validation("FILE_NOT_UPLOADED", "No uploaded file was found for this document."));
        }

        if (stored.SizeBytes > requirement.MaxFileSizeBytes)
        {
            return Result<UploadedDocumentDto>.Failure(Error.Validation("FILE_TOO_LARGE", "File exceeds max size."));
        }

        var contentType = VerificationDocumentFiles.ContentTypeOf(request.StorageKey);
        if (!AllowedFileRules.MatchesMagicBytes(stored.Head, contentType))
        {
            return Result<UploadedDocumentDto>.Failure(Error.Validation("FILE_CONTENT_MISMATCH", "The file content does not match its type."));
        }

        var doc = CompanyVerificationDocument.Create(
            company.Id,
            requirement.Id,
            requirement.DocumentCode,
            request.OriginalFileName,
            request.StorageKey,
            contentType,
            stored.SizeBytes,
            request.FileSha256);

        db.CompanyVerificationDocuments.Add(doc);
        db.AddAuditEntry(
            clock,
            new AuditEntry("COMPANY_VERIFICATION_DOCUMENT_UPLOADED", "CompanyVerificationDocument", doc.Id.ToString(), null, AuditJson.Serialize(new { documentCode = doc.DocumentCode }), AuditOperationResult.Success, ipAddress, company.Id, ActorType.CompanyEmployee),
            callerUserId);

        if (await CompletesApplicationAsync(company, requirement, cancellationToken))
        {
            AlertTeam(company, "A company is ready for review", "شركة جديدة جاهزة للمراجعة");
        }

        await db.SaveChangesAsync(cancellationToken);

        return Result<UploadedDocumentDto>.Success(new UploadedDocumentDto(
            doc.Id,
            doc.DocumentCode,
            doc.OriginalFileName,
            doc.ContentType,
            doc.FileSizeBytes,
            doc.VerificationStatus,
            doc.ReviewNotes,
            doc.CreatedAtUtc));
    }

    public async Task<Result<OnboardingStatusResponse>> GetMyStatusAsync(
        Guid callerTenantId,
        CancellationToken cancellationToken = default)
    {
        var company = await db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == callerTenantId, cancellationToken);
        if (company is null)
        {
            return Result<OnboardingStatusResponse>.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
        }

        return Result<OnboardingStatusResponse>.Success(await BuildOnboardingStatusAsync(company, cancellationToken));
    }

    public async Task<Result<OnboardingStatusResponse>> ResubmitCompanyAsync(
        Guid callerTenantId,
        Guid callerUserId,
        ResubmitCompanyRequest request,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == callerTenantId, cancellationToken);
        if (company is null)
        {
            return Result<OnboardingStatusResponse>.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
        }

        if (company.Status != CompanyStatus.Rejected)
        {
            return Result<OnboardingStatusResponse>.Failure(
                Error.Conflict("RESUBMIT_INVALID_STATUS", $"Only Rejected companies can resubmit (current status: '{company.Status}')."));
        }

        if (!company.AllowResubmission)
        {
            return Result<OnboardingStatusResponse>.Failure(
                Error.Forbidden("RESUBMISSION_NOT_ALLOWED", "This rejected application is not eligible for resubmission."));
        }

        var commercialReg = request.CommercialRegisterNo.Trim();
        if (await db.Companies.AsNoTracking().AnyAsync(
            c => c.Id != company.Id && c.CountryCode == company.CountryCode && c.CommercialRegisterNo == commercialReg,
            cancellationToken))
        {
            return Result<OnboardingStatusResponse>.Failure(
                Error.Conflict("DUPLICATE_COMMERCIAL_REGISTER", "A company with this Commercial Register number is already registered in this country."));
        }

        var prevStatus = company.Status;
        company.Resubmit(
            request.CompanyName,
            request.LegalName,
            request.CommercialRegisterNo,
            request.TaxCardNo,
            request.GoeicRegistryNo,
            request.PhoneNumber,
            request.Address,
            request.ContactPersonName,
            request.LogoStorageKey);

        db.AddAuditEntry(
            clock,
            new AuditEntry("COMPANY_APPLICATION_RESUBMITTED", "Company", company.Id.ToString(), AuditJson.Serialize(new { status = CompanyStatus.Rejected }), AuditJson.Serialize(new { status = CompanyStatus.Pending }), AuditOperationResult.Success, ipAddress, company.Id, ActorType.CompanyEmployee),
            callerUserId);

        db.AddOutboxEvent(
            new CompanyStatusChangedDomainEvent(Guid.CreateVersion7(), company.Id, company.Name, prevStatus, CompanyStatus.Pending, null, false, clock.UtcNow),
            company.Id);
        AlertTeam(company, "A company sent its application again", "شركة بعتت طلبها تاني بعد التعديل");

        await db.SaveChangesAsync(cancellationToken);

        return Result<OnboardingStatusResponse>.Success(await BuildOnboardingStatusAsync(company, cancellationToken));
    }

    /// <summary>Only the last missing document makes an application ready, so a replaced one does not alert the team again.</summary>
    private async Task<bool> CompletesApplicationAsync(Company company, VerificationDocumentRequirement added, CancellationToken cancellationToken)
    {
        var uploaded = await db.CompanyVerificationDocuments.AsNoTracking()
            .Where(d => d.CompanyId == company.Id)
            .Select(d => d.DocumentCode)
            .ToListAsync(cancellationToken);
        var missing = await db.VerificationDocumentRequirements.AsNoTracking()
            .Where(r => r.CountryCode == company.CountryCode && r.CompanyType == company.CompanyType && r.IsActive && r.IsRequired && !uploaded.Contains(r.DocumentCode))
            .Select(r => r.DocumentCode)
            .ToListAsync(cancellationToken);
        return missing.Count == 1 && missing[0] == added.DocumentCode;
    }

    private void AlertTeam(Company company, string titleEn, string titleAr)
        => db.AddOutboxEvent(new PlatformTeamAlertDomainEvent(
            Guid.CreateVersion7(), clock.UtcNow, PlatformPermissions.PlatformAdmin.CompaniesVerify, titleEn, titleAr,
            company.Name, "/admin/verification", nameof(Company), company.Id));

    private async Task<OnboardingStatusResponse> BuildOnboardingStatusAsync(Company company, CancellationToken cancellationToken)
    {
        var reqs = await db.VerificationDocumentRequirements
            .AsNoTracking()
            .Where(r => r.CountryCode == company.CountryCode && r.CompanyType == company.CompanyType && r.IsActive)
            .OrderBy(r => r.DisplayOrder)
            .Select(RequirementProjection)
            .ToListAsync(cancellationToken);

        // Protected by EF Core Tenant Global Filter + SQL Server RLS
        var docs = await db.CompanyVerificationDocuments
            .AsNoTracking()
            .Where(d => d.CompanyId == company.Id)
            .OrderByDescending(d => d.CreatedAtUtc)
            .Select(d => new UploadedDocumentDto(
                d.Id,
                d.DocumentCode,
                d.OriginalFileName,
                d.ContentType,
                d.FileSizeBytes,
                d.VerificationStatus,
                d.ReviewNotes,
                d.CreatedAtUtc,
                null,
                null))
            .ToListAsync(cancellationToken);

        var uploadedCodes = docs.Select(d => d.DocumentCode).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var missingCodes = reqs
            .Where(r => r.IsRequired && !uploadedCodes.Contains(r.DocumentCode))
            .Select(r => r.DocumentCode)
            .ToList();

        return new OnboardingStatusResponse(
            company.Id,
            company.Name,
            company.LegalName,
            company.CompanyType,
            company.Status,
            company.CountryCode,
            company.CommercialRegisterNo,
            company.TaxCardNo,
            company.GoeicRegistryNo,
            company.OfficialEmail,
            company.PhoneNumber,
            company.Address,
            company.ContactPersonName,
            company.RejectionReason,
            company.AllowResubmission,
            company.SuspensionReason,
            company.IsPlatformVip,
            reqs,
            docs,
            missingCodes);
    }

    internal static readonly Expression<Func<VerificationDocumentRequirement, VerificationRequirementDto>> RequirementProjection = r => new VerificationRequirementDto(
        r.Id,
        r.CountryCode,
        r.CompanyType,
        r.DocumentCode,
        r.DisplayNameAr,
        r.DisplayNameEn,
        r.DescriptionAr,
        r.DescriptionEn,
        r.IsRequired,
        r.IsActive,
        r.DisplayOrder,
        r.AllowedMimeTypes,
        r.MaxFileSizeBytes);

    internal static VerificationRequirementDto MapRequirement(VerificationDocumentRequirement r) => new(
        r.Id,
        r.CountryCode,
        r.CompanyType,
        r.DocumentCode,
        r.DisplayNameAr,
        r.DisplayNameEn,
        r.DescriptionAr,
        r.DescriptionEn,
        r.IsRequired,
        r.IsActive,
        r.DisplayOrder,
        r.AllowedMimeTypes,
        r.MaxFileSizeBytes);
}

using Microsoft.EntityFrameworkCore;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Primitives;

namespace Platform.Modules.Identity.Application;

public interface IVerificationAdminService
{
    Task<Result<PagedResult<AdminCompanyListItemDto>>> ListCompaniesAsync(
        CompanyStatus? status,
        CompanyType? companyType,
        string? search,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);

    Task<Result<AdminCompanyDetailDto>> GetCompanyDetailAsync(
        Guid companyId,
        Guid adminUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default);

    Task<Result> MarkUnderReviewAsync(Guid companyId, Guid adminUserId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> ApproveCompanyAsync(Guid companyId, Guid adminUserId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> RejectCompanyAsync(Guid companyId, Guid adminUserId, RejectCompanyRequest request, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> SuspendCompanyAsync(Guid companyId, Guid adminUserId, SuspendCompanyRequest request, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> ReactivateCompanyAsync(Guid companyId, Guid adminUserId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> SetPlatformVipAsync(Guid companyId, Guid adminUserId, SetPlatformVipRequest request, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result<IReadOnlyList<VerificationRequirementDto>>> ListRequirementsAsync(string? countryCode, CompanyType? companyType, CancellationToken cancellationToken = default);
    Task<Result<VerificationRequirementDto>> UpsertRequirementAsync(Guid adminUserId, UpsertVerificationRequirementRequest request, string? ipAddress, CancellationToken cancellationToken = default);
}

public sealed class VerificationAdminService(
    IdentityDbContext db,
    TenantContext tenantContext,
    IDocumentStorage storage,
    IDateTimeProvider clock) : IVerificationAdminService
{
    private const int MaxListSize = 200;
    public async Task<Result<PagedResult<AdminCompanyListItemDto>>> ListCompaniesAsync(
        CompanyStatus? status,
        CompanyType? companyType,
        string? search,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        var safePage = Math.Max(1, page);
        var safeSize = Math.Clamp(pageSize, 1, 100);

        using (tenantContext.BeginTemporarySystemBypass())
        {
            var query = db.Companies.AsNoTracking().AsQueryable();

            if (status.HasValue)
            {
                query = query.Where(c => c.Status == status.Value);
            }

            if (companyType.HasValue)
            {
                query = query.Where(c => c.CompanyType == companyType.Value);
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var term = search.Trim();
                query = query.Where(c =>
                    c.Name.Contains(term) ||
                    c.LegalName.Contains(term) ||
                    c.CommercialRegisterNo.Contains(term) ||
                    c.OfficialEmail.Contains(term));
            }

            var totalCount = await query.CountAsync(cancellationToken);
            var items = await query
                .OrderByDescending(c => c.CreatedAtUtc)
                .Skip((safePage - 1) * safeSize)
                .Take(safeSize)
                .Select(c => new AdminCompanyListItemDto(
                    c.Id,
                    c.Name,
                    c.LegalName,
                    c.CompanyType,
                    c.Status,
                    c.CountryCode,
                    c.CommercialRegisterNo,
                    c.GoeicRegistryNo,
                    c.OfficialEmail,
                    c.IsPlatformVip,
                    c.VerificationDocuments.Count,
                    c.CreatedAtUtc,
                    c.VerifiedAtUtc))
                .ToListAsync(cancellationToken);

            return Result<PagedResult<AdminCompanyListItemDto>>.Success(
                new PagedResult<AdminCompanyListItemDto>(items, safePage, safeSize, totalCount, safePage * safeSize < totalCount));
        }
    }

    public async Task<Result<AdminCompanyDetailDto>> GetCompanyDetailAsync(
        Guid companyId,
        Guid adminUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var utcNow = clock.UtcNow;
        using (tenantContext.BeginTemporarySystemBypass())
        {
            var company = await db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == companyId, cancellationToken);
            if (company is null)
            {
                return Result<AdminCompanyDetailDto>.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
            }

            var reqs = await db.VerificationDocumentRequirements
                .AsNoTracking()
                .Where(r => r.CountryCode == company.CountryCode && r.CompanyType == company.CompanyType && r.IsActive)
                .OrderBy(r => r.DisplayOrder)
                .Select(OnboardingService.RequirementProjection)
                .ToListAsync(cancellationToken);

            var rawDocs = await db.CompanyVerificationDocuments
                .AsNoTracking()
                .Where(d => d.CompanyId == company.Id)
                .OrderByDescending(d => d.CreatedAtUtc)
                .Take(MaxListSize)
                .Select(d => new
                {
                    d.Id,
                    d.DocumentCode,
                    d.OriginalFileName,
                    d.ContentType,
                    d.FileSizeBytes,
                    d.VerificationStatus,
                    d.ReviewNotes,
                    d.CreatedAtUtc,
                    d.StorageKey
                })
                .ToListAsync(cancellationToken);

            var docs = rawDocs.Select(d =>
            {
                var signed = storage.CreateDownloadUrl(d.StorageKey, utcNow);
                return new UploadedDocumentDto(
                    d.Id,
                    d.DocumentCode,
                    d.OriginalFileName,
                    d.ContentType,
                    d.FileSizeBytes,
                    d.VerificationStatus,
                    d.ReviewNotes,
                    d.CreatedAtUtc,
                    signed.Url,
                    signed.ExpiresAtUtc);
            }).ToList();

            var uploadedCodes = docs.Select(d => d.DocumentCode).ToHashSet(StringComparer.OrdinalIgnoreCase);
            var missingCodes = reqs
                .Where(r => r.IsRequired && !uploadedCodes.Contains(r.DocumentCode))
                .Select(r => r.DocumentCode)
                .ToList();

            db.AddAuditEntry(
                clock,
                new AuditEntry("ADMIN_VERIFICATION_DOCS_VIEWED", "Company", company.Id.ToString(), null, AuditJson.Serialize(new { documentsCount = docs.Count }), AuditOperationResult.Success, ipAddress, company.Id, ActorType.PlatformAdmin),
                adminUserId);
            await db.SaveChangesAsync(cancellationToken);

            return Result<AdminCompanyDetailDto>.Success(new AdminCompanyDetailDto(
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
                company.IsPlatformVip,
                company.RejectionReason,
                company.AllowResubmission,
                company.SuspensionReason,
                company.CreatedAtUtc,
                company.VerifiedAtUtc,
                reqs,
                docs,
                missingCodes));
        }
    }

    public async Task<Result> MarkUnderReviewAsync(Guid companyId, Guid adminUserId, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == companyId, cancellationToken);
        if (company is null)
        {
            return Result.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
        }

        if (company.Status != CompanyStatus.Pending)
        {
            return Result.Failure(Error.Conflict("INVALID_STATUS_TRANSITION", $"Only Pending companies can move to UnderReview (current: '{company.Status}')."));
        }

        var prev = company.Status;
        company.MarkUnderReview();
        db.AddAuditEntry(clock, new AuditEntry("ADMIN_COMPANY_UNDER_REVIEW", "Company", company.Id.ToString(), AuditJson.Serialize(new { status = prev }), AuditJson.Serialize(new { status = CompanyStatus.UnderReview }), AuditOperationResult.Success, ipAddress, company.Id, ActorType.PlatformAdmin), adminUserId);
        db.AddOutboxEvent(new CompanyStatusChangedDomainEvent(Guid.CreateVersion7(), company.Id, company.Name, prev, CompanyStatus.UnderReview, null, false, clock.UtcNow), company.Id);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ApproveCompanyAsync(Guid companyId, Guid adminUserId, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var utcNow = clock.UtcNow;
        using (tenantContext.BeginTemporarySystemBypass())
        {
            var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == companyId, cancellationToken);
            if (company is null)
            {
                return Result.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
            }

            if (company.Status is not (CompanyStatus.Pending or CompanyStatus.UnderReview))
            {
                return Result.Failure(Error.Conflict("INVALID_STATUS_TRANSITION", $"Cannot approve company from status '{company.Status}'."));
            }

            var requiredCodes = await db.VerificationDocumentRequirements
                .AsNoTracking()
                .Where(r => r.CountryCode == company.CountryCode && r.CompanyType == company.CompanyType && r.IsActive && r.IsRequired)
                .Select(r => r.DocumentCode)
                .ToListAsync(cancellationToken);

            var uploadedDocs = await db.CompanyVerificationDocuments
                .Where(d => d.CompanyId == company.Id)
                .ToListAsync(cancellationToken);

            var uploadedCodes = uploadedDocs.Select(d => d.DocumentCode).ToHashSet(StringComparer.OrdinalIgnoreCase);
            var missing = requiredCodes.Where(code => !uploadedCodes.Contains(code)).ToList();
            if (missing.Count > 0)
            {
                return Result.Failure(Error.Validation(
                    "MISSING_REQUIRED_DOCUMENTS",
                    $"Cannot approve company. Missing required verification documents: {string.Join(", ", missing)}."));
            }

            var prev = company.Status;
            company.Approve(adminUserId, utcNow);
            foreach (var doc in uploadedDocs)
            {
                doc.SetReviewResult(DocumentVerificationStatus.Accepted, "Verified upon company approval.");
            }

            db.AddAuditEntry(clock, new AuditEntry("ADMIN_COMPANY_APPROVED", "Company", company.Id.ToString(), AuditJson.Serialize(new { status = prev }), AuditJson.Serialize(new { status = CompanyStatus.Approved }), AuditOperationResult.Success, ipAddress, company.Id, ActorType.PlatformAdmin), adminUserId);
            db.AddOutboxEvent(new CompanyStatusChangedDomainEvent(Guid.CreateVersion7(), company.Id, company.Name, prev, CompanyStatus.Approved, null, false, utcNow), company.Id);
            await db.SaveChangesAsync(cancellationToken);
            return Result.Success();
        }
    }

    public async Task<Result> RejectCompanyAsync(Guid companyId, Guid adminUserId, RejectCompanyRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Reason))
        {
            return Result.Failure(Error.Validation("REJECTION_REASON_REQUIRED", "A rejection reason is mandatory."));
        }

        var utcNow = clock.UtcNow;
        var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == companyId, cancellationToken);
        if (company is null)
        {
            return Result.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
        }

        if (company.Status is not (CompanyStatus.Pending or CompanyStatus.UnderReview))
        {
            return Result.Failure(Error.Conflict("INVALID_STATUS_TRANSITION", $"Cannot reject company from status '{company.Status}'."));
        }

        var prev = company.Status;
        company.Reject(request.Reason, request.AllowResubmission, adminUserId, utcNow);

        db.AddAuditEntry(clock, new AuditEntry("ADMIN_COMPANY_REJECTED", "Company", company.Id.ToString(), AuditJson.Serialize(new { status = prev }), AuditJson.Serialize(new { status = CompanyStatus.Rejected, allowResubmission = request.AllowResubmission }), AuditOperationResult.Success, ipAddress, company.Id, ActorType.PlatformAdmin), adminUserId);
        db.AddOutboxEvent(new CompanyStatusChangedDomainEvent(Guid.CreateVersion7(), company.Id, company.Name, prev, CompanyStatus.Rejected, request.Reason.Trim(), request.AllowResubmission, utcNow), company.Id);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> SuspendCompanyAsync(Guid companyId, Guid adminUserId, SuspendCompanyRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Reason))
        {
            return Result.Failure(Error.Validation("SUSPENSION_REASON_REQUIRED", "A suspension reason is mandatory."));
        }

        var utcNow = clock.UtcNow;
        var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == companyId, cancellationToken);
        if (company is null)
        {
            return Result.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
        }

        if (company.Status != CompanyStatus.Approved)
        {
            return Result.Failure(Error.Conflict("INVALID_STATUS_TRANSITION", $"Only Approved companies can be suspended (current: '{company.Status}')."));
        }

        var prev = company.Status;
        company.Suspend(request.Reason, adminUserId, utcNow);

        // Immediately terminate ALL active sessions (Web & Mobile) for every employee of this company!
        var companyUsers = await db.Users.Where(u => u.CompanyId == company.Id).ToListAsync(cancellationToken);
        foreach (var u in companyUsers)
        {
            u.RotateSecurityStamp();
        }

        var activeTokens = await db.RefreshTokens
            .Where(rt => rt.TenantId == company.Id && rt.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);
        foreach (var rt in activeTokens)
        {
            rt.Revoke(utcNow, "COMPANY_SUSPENDED");
        }

        var activeDevices = await db.UserDevices
            .Where(d => d.TenantId == company.Id && !d.IsRevoked)
            .ToListAsync(cancellationToken);
        foreach (var d in activeDevices)
        {
            d.Revoke(utcNow);
        }

        db.AddAuditEntry(clock, new AuditEntry("ADMIN_COMPANY_SUSPENDED", "Company", company.Id.ToString(), AuditJson.Serialize(new { status = prev }), AuditJson.Serialize(new { status = CompanyStatus.Suspended, revokedUsers = companyUsers.Count, revokedTokens = activeTokens.Count }), AuditOperationResult.Success, ipAddress, company.Id, ActorType.PlatformAdmin), adminUserId);
        db.AddOutboxEvent(new CompanyStatusChangedDomainEvent(Guid.CreateVersion7(), company.Id, company.Name, prev, CompanyStatus.Suspended, request.Reason.Trim(), false, utcNow), company.Id);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ReactivateCompanyAsync(Guid companyId, Guid adminUserId, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var utcNow = clock.UtcNow;
        var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == companyId, cancellationToken);
        if (company is null)
        {
            return Result.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
        }

        if (company.Status != CompanyStatus.Suspended)
        {
            return Result.Failure(Error.Conflict("INVALID_STATUS_TRANSITION", $"Only Suspended companies can be reactivated (current: '{company.Status}')."));
        }

        var prev = company.Status;
        company.Reactivate(adminUserId, utcNow);

        db.AddAuditEntry(clock, new AuditEntry("ADMIN_COMPANY_REACTIVATED", "Company", company.Id.ToString(), AuditJson.Serialize(new { status = prev }), AuditJson.Serialize(new { status = CompanyStatus.Approved }), AuditOperationResult.Success, ipAddress, company.Id, ActorType.PlatformAdmin), adminUserId);
        db.AddOutboxEvent(new CompanyStatusChangedDomainEvent(Guid.CreateVersion7(), company.Id, company.Name, prev, CompanyStatus.Approved, null, false, utcNow), company.Id);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> SetPlatformVipAsync(Guid companyId, Guid adminUserId, SetPlatformVipRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == companyId, cancellationToken);
        if (company is null)
        {
            return Result.Failure(Error.NotFound("COMPANY_NOT_FOUND", "Company not found."));
        }

        if (company.CompanyType != CompanyType.Brokerage)
        {
            return Result.Failure(Error.Validation("VIP_BROKERAGE_ONLY", "Platform VIP status applies exclusively to Brokerage companies."));
        }

        var prev = company.IsPlatformVip;
        company.SetPlatformVip(request.IsPlatformVip);

        db.AddAuditEntry(clock, new AuditEntry("ADMIN_COMPANY_PLATFORM_VIP_UPDATED", "Company", company.Id.ToString(), AuditJson.Serialize(new { isPlatformVip = prev }), AuditJson.Serialize(new { isPlatformVip = request.IsPlatformVip }), AuditOperationResult.Success, ipAddress, company.Id, ActorType.PlatformAdmin), adminUserId);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<VerificationRequirementDto>>> ListRequirementsAsync(
        string? countryCode,
        CompanyType? companyType,
        CancellationToken cancellationToken = default)
    {
        var query = db.VerificationDocumentRequirements.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(countryCode))
        {
            var c = countryCode.Trim().ToUpperInvariant();
            query = query.Where(r => r.CountryCode == c);
        }

        if (companyType.HasValue)
        {
            query = query.Where(r => r.CompanyType == companyType.Value);
        }

        var items = await query
            .OrderBy(r => r.CountryCode)
            .ThenBy(r => r.CompanyType)
            .ThenBy(r => r.DisplayOrder)
            .Take(MaxListSize)
            .Select(OnboardingService.RequirementProjection)
            .ToListAsync(cancellationToken);

        return Result<IReadOnlyList<VerificationRequirementDto>>.Success(items);
    }

    public async Task<Result<VerificationRequirementDto>> UpsertRequirementAsync(
        Guid adminUserId,
        UpsertVerificationRequirementRequest request,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var country = request.CountryCode.Trim().ToUpperInvariant();
        var code = request.DocumentCode.Trim().ToUpperInvariant();

        var existing = await db.VerificationDocumentRequirements
            .FirstOrDefaultAsync(r => r.CountryCode == country && r.CompanyType == request.CompanyType && r.DocumentCode == code, cancellationToken);

        if (existing is null)
        {
            existing = VerificationDocumentRequirement.Create(
                country,
                request.CompanyType,
                code,
                request.DisplayNameAr,
                request.DisplayNameEn,
                request.DescriptionAr,
                request.DescriptionEn,
                request.IsRequired,
                request.DisplayOrder,
                request.AllowedMimeTypes,
                request.MaxFileSizeBytes);
            db.VerificationDocumentRequirements.Add(existing);
            db.AddAuditEntry(clock, new AuditEntry("ADMIN_VERIFICATION_REQ_CREATED", "VerificationDocumentRequirement", existing.Id.ToString(), null, AuditJson.Serialize(new { code, isRequired = request.IsRequired }), AuditOperationResult.Success, ipAddress, null, ActorType.PlatformAdmin), adminUserId);
        }
        else
        {
            var prevRequired = existing.IsRequired;
            existing.UpdatePolicy(
                request.DisplayNameAr,
                request.DisplayNameEn,
                request.DescriptionAr,
                request.DescriptionEn,
                request.IsRequired,
                request.IsActive,
                request.DisplayOrder,
                string.IsNullOrWhiteSpace(request.AllowedMimeTypes) ? existing.AllowedMimeTypes : request.AllowedMimeTypes,
                request.MaxFileSizeBytes);
            db.AddAuditEntry(clock, new AuditEntry("ADMIN_VERIFICATION_REQ_UPDATED", "VerificationDocumentRequirement", existing.Id.ToString(), AuditJson.Serialize(new { isRequired = prevRequired }), AuditJson.Serialize(new { isRequired = request.IsRequired, isActive = request.IsActive }), AuditOperationResult.Success, ipAddress, null, ActorType.PlatformAdmin), adminUserId);
        }

        await db.SaveChangesAsync(cancellationToken);
        return Result<VerificationRequirementDto>.Success(OnboardingService.MapRequirement(existing));
    }
}

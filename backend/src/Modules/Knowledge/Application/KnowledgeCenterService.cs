using Microsoft.EntityFrameworkCore;
using Platform.Modules.Knowledge.Domain;
using Platform.Modules.Knowledge.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Knowledge.Application;

public interface IKnowledgeCenterService
{
    Task<Result<PagedResult<KnowledgeDocumentSummaryDto>>> ListDeveloperDocumentsAsync(KnowledgeDocumentFilter filter, CancellationToken ct = default);
    Task<Result<KnowledgeDocumentDetailDto>> GetDeveloperDocumentAsync(Guid documentId, CancellationToken ct = default);
    Task<Result<KnowledgeDocumentDetailDto>> CreateDocumentAsync(CreateKnowledgeDocumentRequest request, CancellationToken ct = default);
    Task<Result<KnowledgeDocumentDetailDto>> UpdateDocumentAsync(Guid documentId, UpdateKnowledgeDocumentRequest request, CancellationToken ct = default);
    Task<Result<KnowledgeDocumentSummaryDto>> ToggleAiSourceAsync(Guid documentId, bool enabled, CancellationToken ct = default);
    Task<Result<KnowledgeDocumentSummaryDto>> SetStatusAsync(Guid documentId, KnowledgeDocumentStatus status, CancellationToken ct = default);
    Task<Result> DeleteDocumentAsync(Guid documentId, CancellationToken ct = default);

    Task<Result<PrepareKnowledgeVersionUploadResponse>> PrepareVersionUploadAsync(Guid documentId, PrepareKnowledgeVersionUploadRequest request, CancellationToken ct = default);
    Task<Result<KnowledgeDocumentDetailDto>> ConfirmVersionUploadAsync(Guid documentId, Guid versionId, CancellationToken ct = default);
    Task<Result<KnowledgeDocumentDetailDto>> CreateTextRevisionAsync(Guid documentId, CreateKnowledgeTextRevisionRequest request, CancellationToken ct = default);

    Task<Result<PagedResult<KnowledgeDocumentSummaryDto>>> ListLibraryAsync(KnowledgeDocumentFilter filter, CancellationToken ct = default);
    Task<Result<KnowledgeDocumentDetailDto>> GetLibraryDocumentAsync(Guid documentId, CancellationToken ct = default);
    Task<Result<KnowledgeDownloadUrlDto>> GetAuthorizedDownloadUrlAsync(Guid documentId, int? versionNumber, CancellationToken ct = default);
}

/// <summary>
/// Manages Developer Knowledge Center documents, versioned S3 uploads (Magic-Byte verified),
/// AI Source toggles, and Dual-VIP authorized Brokerage library discovery (FR-27).
/// </summary>
public sealed class KnowledgeCenterService(
    KnowledgeDbContext db,
    ICatalogUnitLifecycleWriter catalogLookup,
    ICompanyDirectory companies,
    IVipPartnerMembershipReader vipReader,
    IDeveloperSupportAudienceReader staffLookup,
    IObjectStorage storage,
    ICompanyEntitlementReader entitlements,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IKnowledgeCenterService
{
    private const int MaxPageSize = 100;

    public async Task<Result<PagedResult<KnowledgeDocumentSummaryDto>>> ListDeveloperDocumentsAsync(
        KnowledgeDocumentFilter filter,
        CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can manage Knowledge Center items.");
        }

        var query = ApplyFilters(
            db.KnowledgeDocuments.AsNoTracking().Where(d => d.TenantId == tenantContext.TenantId.Value),
            filter);

        return Result<PagedResult<KnowledgeDocumentSummaryDto>>.Success(await PaginateSummariesAsync(query, filter, ct));
    }

    public async Task<Result<KnowledgeDocumentDetailDto>> GetDeveloperDocumentAsync(Guid documentId, CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can view internal knowledge items.");
        }

        var doc = await db.KnowledgeDocuments.AsNoTracking()
            .Include(d => d.Versions)
            .FirstOrDefaultAsync(d => d.Id == documentId && d.TenantId == tenantContext.TenantId.Value, ct);

        if (doc is null)
        {
            return Error.NotFound("KNOWLEDGE_DOC_NOT_FOUND", "Knowledge document not found.");
        }

        return Result<KnowledgeDocumentDetailDto>.Success(ToDetailDto(doc, clock.UtcNow));
    }

    public async Task<Result<KnowledgeDocumentDetailDto>> CreateDocumentAsync(
        CreateKnowledgeDocumentRequest request,
        CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can create knowledge items.");
        }

        var devId = tenantContext.TenantId.Value;
        if (request.VisibilityMode == KnowledgeVisibilityMode.MyVipPartnersOnly
            && await entitlements.FindLockAsync(devId, PlanFeatures.VipPartners, ct) is { } locked)
        {
            return locked;
        }

        var resolvedLinks = await ResolveProjectAndUnitAsync(devId, request.ProjectId, request.UnitId, ct);
        if (resolvedLinks.IsFailure)
        {
            return resolvedLinks.Error;
        }

        var (projectId, projectName, unitId, unitCode) = resolvedLinks.Value!;
        var devName = await companies.GetNameAsync(devId, ct) ?? "Developer";
        var now = clock.UtcNow;

        var doc = KnowledgeDocument.Create(
            devId,
            devName,
            request.Title,
            request.Description,
            request.Category,
            projectId,
            projectName,
            unitId,
            unitCode,
            request.VisibilityMode,
            request.InitialStatus,
            request.IsAiSourceEnabled,
            request.LanguageCode,
            request.TagsCsv,
            request.FaqQuestion,
            request.FaqAnswer,
            now);

        // If text/FAQ content is supplied on creation, create initial v1 text revision automatically
        if (!string.IsNullOrWhiteSpace(request.FaqAnswer))
        {
            var actorName = await ResolveActorNameAsync(tenantContext.UserId.Value, ct);
            var snapshot = string.IsNullOrWhiteSpace(request.FaqQuestion)
                ? request.FaqAnswer.Trim()
                : $"Q: {request.FaqQuestion.Trim()}\nA: {request.FaqAnswer.Trim()}";
            var v1 = KnowledgeDocumentVersion.CreateTextRevision(
                devId, doc.Id, 1, "Initial content", snapshot, tenantContext.UserId.Value, actorName, now);
            doc.Versions.Add(v1);
            doc.RecordTextRevision(1, request.FaqQuestion, request.FaqAnswer, now);
        }

        db.KnowledgeDocuments.Add(doc);
        db.AddAuditEntry(clock, new AuditEntry(
            "KNOWLEDGE_DOC_CREATED",
            nameof(KnowledgeDocument),
            doc.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new
            {
                doc.Title,
                doc.Category,
                doc.VisibilityMode,
                doc.Status,
                doc.IsAiSourceEnabled,
                doc.ProjectId,
                doc.UnitId
            })));

        await db.SaveChangesAsync(ct);
        return Result<KnowledgeDocumentDetailDto>.Success(ToDetailDto(doc, now));
    }

    public async Task<Result<KnowledgeDocumentDetailDto>> UpdateDocumentAsync(
        Guid documentId,
        UpdateKnowledgeDocumentRequest request,
        CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can update knowledge items.");
        }

        var devId = tenantContext.TenantId.Value;
        var doc = await db.KnowledgeDocuments
            .Include(d => d.Versions)
            .FirstOrDefaultAsync(d => d.Id == documentId && d.TenantId == devId, ct);

        if (doc is null)
        {
            return Error.NotFound("KNOWLEDGE_DOC_NOT_FOUND", "Knowledge document not found.");
        }

        if (request.VisibilityMode == KnowledgeVisibilityMode.MyVipPartnersOnly
            && doc.VisibilityMode != request.VisibilityMode
            && await entitlements.FindLockAsync(devId, PlanFeatures.VipPartners, ct) is { } locked)
        {
            return locked;
        }

        var resolvedLinks = await ResolveProjectAndUnitAsync(devId, request.ProjectId, request.UnitId, ct);
        if (resolvedLinks.IsFailure)
        {
            return resolvedLinks.Error;
        }

        if (request.RowVersion is { Length: > 0 })
        {
            db.Entry(doc).Property(nameof(KnowledgeDocument.RowVersion)).OriginalValue = request.RowVersion;
        }

        var previous = new { doc.Title, doc.Category, doc.VisibilityMode, doc.ProjectId, doc.UnitId };
        var (projectId, projectName, unitId, unitCode) = resolvedLinks.Value!;
        var now = clock.UtcNow;

        doc.UpdateMetadata(
            request.Title,
            request.Description,
            request.Category,
            projectId,
            projectName,
            unitId,
            unitCode,
            request.VisibilityMode,
            request.LanguageCode,
            request.TagsCsv,
            request.FaqQuestion,
            request.FaqAnswer,
            now);

        db.AddAuditEntry(clock, new AuditEntry(
            "KNOWLEDGE_DOC_UPDATED",
            nameof(KnowledgeDocument),
            doc.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(previous),
            NewValuesJson: AuditJson.Serialize(new { doc.Title, doc.Category, doc.VisibilityMode, doc.ProjectId, doc.UnitId })));

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Error.Conflict("KNOWLEDGE_DOC_CONFLICT", "This document was updated by another user. Refresh and try again.");
        }

        return Result<KnowledgeDocumentDetailDto>.Success(ToDetailDto(doc, now));
    }

    public async Task<Result<KnowledgeDocumentSummaryDto>> ToggleAiSourceAsync(
        Guid documentId,
        bool enabled,
        CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can manage AI knowledge sources.");
        }

        var doc = await db.KnowledgeDocuments
            .FirstOrDefaultAsync(d => d.Id == documentId && d.TenantId == tenantContext.TenantId.Value, ct);
        if (doc is null)
        {
            return Error.NotFound("KNOWLEDGE_DOC_NOT_FOUND", "Knowledge document not found.");
        }

        var previous = doc.IsAiSourceEnabled;
        doc.SetAiSourceEnabled(enabled, clock.UtcNow);
        db.AddAuditEntry(clock, new AuditEntry(
            "KNOWLEDGE_AI_SOURCE_TOGGLED",
            nameof(KnowledgeDocument),
            doc.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { IsAiSourceEnabled = previous }),
            NewValuesJson: AuditJson.Serialize(new { IsAiSourceEnabled = enabled, doc.VisibilityMode })));

        await db.SaveChangesAsync(ct);
        return Result<KnowledgeDocumentSummaryDto>.Success(ToSummaryDto(doc));
    }

    public async Task<Result<KnowledgeDocumentSummaryDto>> SetStatusAsync(
        Guid documentId,
        KnowledgeDocumentStatus status,
        CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can change document status.");
        }

        var doc = await db.KnowledgeDocuments
            .FirstOrDefaultAsync(d => d.Id == documentId && d.TenantId == tenantContext.TenantId.Value, ct);
        if (doc is null)
        {
            return Error.NotFound("KNOWLEDGE_DOC_NOT_FOUND", "Knowledge document not found.");
        }

        var previous = doc.Status;
        doc.SetStatus(status, clock.UtcNow);
        db.AddAuditEntry(clock, new AuditEntry(
            "KNOWLEDGE_DOC_STATUS_CHANGED",
            nameof(KnowledgeDocument),
            doc.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { Status = previous }),
            NewValuesJson: AuditJson.Serialize(new { Status = status })));

        await db.SaveChangesAsync(ct);
        return Result<KnowledgeDocumentSummaryDto>.Success(ToSummaryDto(doc));
    }

    public async Task<Result> DeleteDocumentAsync(Guid documentId, CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue)
        {
            return Result.Failure(Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can delete knowledge items."));
        }

        var doc = await db.KnowledgeDocuments
            .FirstOrDefaultAsync(d => d.Id == documentId && d.TenantId == tenantContext.TenantId.Value, ct);
        if (doc is null)
        {
            return Result.Failure(Error.NotFound("KNOWLEDGE_DOC_NOT_FOUND", "Knowledge document not found."));
        }

        db.KnowledgeDocuments.Remove(doc);
        db.AddAuditEntry(clock, new AuditEntry(
            "KNOWLEDGE_DOC_DELETED",
            nameof(KnowledgeDocument),
            doc.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { doc.Title, doc.Category, doc.CurrentVersionNumber })));

        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<PrepareKnowledgeVersionUploadResponse>> PrepareVersionUploadAsync(
        Guid documentId,
        PrepareKnowledgeVersionUploadRequest request,
        CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can upload knowledge files.");
        }

        var devId = tenantContext.TenantId.Value;
        var doc = await db.KnowledgeDocuments
            .Include(d => d.Versions)
            .FirstOrDefaultAsync(d => d.Id == documentId && d.TenantId == devId, ct);
        if (doc is null)
        {
            return Error.NotFound("KNOWLEDGE_DOC_NOT_FOUND", "Knowledge document not found.");
        }

        var nextVersion = (doc.Versions.Count == 0 ? 0 : doc.Versions.Max(v => v.VersionNumber)) + 1;
        var now = clock.UtcNow;
        var contentType = request.ContentType.Trim().ToLowerInvariant();
        var storageKey = KnowledgeFileRules.NewKnowledgeStorageKey(devId, doc.Id, nextVersion, contentType);
        var presigned = storage.CreateObjectUploadUrl(storageKey, contentType, now);
        var actorName = await ResolveActorNameAsync(tenantContext.UserId.Value, ct);

        var version = KnowledgeDocumentVersion.CreatePendingFile(
            devId,
            doc.Id,
            nextVersion,
            request.ChangeNote ?? $"Uploaded {request.FileName}",
            storageKey,
            request.FileName,
            contentType,
            request.SizeBytes,
            tenantContext.UserId.Value,
            actorName,
            now);

        db.KnowledgeDocumentVersions.Add(version);
        await db.SaveChangesAsync(ct);

        return Result<PrepareKnowledgeVersionUploadResponse>.Success(new PrepareKnowledgeVersionUploadResponse(
            version.Id,
            nextVersion,
            presigned.StorageKey,
            presigned.Url,
            presigned.Method,
            presigned.ExpiresAtUtc,
            presigned.RequiredHeaders));
    }

    public async Task<Result<KnowledgeDocumentDetailDto>> ConfirmVersionUploadAsync(
        Guid documentId,
        Guid versionId,
        CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can confirm knowledge uploads.");
        }

        var devId = tenantContext.TenantId.Value;
        var doc = await db.KnowledgeDocuments
            .Include(d => d.Versions)
            .FirstOrDefaultAsync(d => d.Id == documentId && d.TenantId == devId, ct);
        if (doc is null)
        {
            return Error.NotFound("KNOWLEDGE_DOC_NOT_FOUND", "Knowledge document not found.");
        }

        var version = doc.Versions.FirstOrDefault(v => v.Id == versionId);
        if (version is null || string.IsNullOrWhiteSpace(version.StorageKey) || string.IsNullOrWhiteSpace(version.ContentType))
        {
            return Error.NotFound("KNOWLEDGE_VERSION_NOT_FOUND", "Pending file version not found.");
        }

        var inspected = await storage.InspectObjectAsync(version.StorageKey, ct);
        if (inspected is null)
        {
            return Error.Validation("FILE_NOT_UPLOADED", "Uploaded file was not found in storage.");
        }

        if (inspected.SizeBytes <= 0 || inspected.SizeBytes > KnowledgeFileRules.MaxDocumentBytes)
        {
            await storage.DeleteObjectAsync(version.StorageKey, ct);
            return Error.Validation("FILE_TOO_LARGE", "Uploaded file exceeds the 25 MB limit.");
        }

        if (!KnowledgeFileRules.MatchesMagicBytes(inspected.Head, version.ContentType))
        {
            await storage.DeleteObjectAsync(version.StorageKey, ct);
            return Error.Validation("INVALID_FILE_SIGNATURE", "Uploaded file content does not match its declared MIME type.");
        }

        var now = clock.UtcNow;
        version.MarkFileVerified(inspected.SizeBytes, now);
        doc.PromoteVerifiedVersion(version, now);

        db.AddAuditEntry(clock, new AuditEntry(
            "KNOWLEDGE_VERSION_UPLOADED",
            nameof(KnowledgeDocument),
            doc.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new
            {
                version.VersionNumber,
                version.FileName,
                version.ContentType,
                SizeBytes = inspected.SizeBytes
            })));

        await db.SaveChangesAsync(ct);
        return Result<KnowledgeDocumentDetailDto>.Success(ToDetailDto(doc, now));
    }

    public async Task<Result<KnowledgeDocumentDetailDto>> CreateTextRevisionAsync(
        Guid documentId,
        CreateKnowledgeTextRevisionRequest request,
        CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can create knowledge revisions.");
        }

        var devId = tenantContext.TenantId.Value;
        var doc = await db.KnowledgeDocuments
            .Include(d => d.Versions)
            .FirstOrDefaultAsync(d => d.Id == documentId && d.TenantId == devId, ct);
        if (doc is null)
        {
            return Error.NotFound("KNOWLEDGE_DOC_NOT_FOUND", "Knowledge document not found.");
        }

        var nextVersion = (doc.Versions.Count == 0 ? 0 : doc.Versions.Max(v => v.VersionNumber)) + 1;
        var now = clock.UtcNow;
        var actorName = await ResolveActorNameAsync(tenantContext.UserId.Value, ct);
        var effectiveQuestion = request.FaqQuestion ?? doc.FaqQuestion;
        var snapshot = string.IsNullOrWhiteSpace(effectiveQuestion)
            ? request.FaqAnswer.Trim()
            : $"Q: {effectiveQuestion.Trim()}\nA: {request.FaqAnswer.Trim()}";

        var version = KnowledgeDocumentVersion.CreateTextRevision(
            devId, doc.Id, nextVersion, request.ChangeNote, snapshot, tenantContext.UserId.Value, actorName, now);
        db.KnowledgeDocumentVersions.Add(version);
        doc.Versions.Add(version);
        doc.RecordTextRevision(nextVersion, effectiveQuestion, request.FaqAnswer, now);

        db.AddAuditEntry(clock, new AuditEntry(
            "KNOWLEDGE_TEXT_REVISION_CREATED",
            nameof(KnowledgeDocument),
            doc.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { VersionNumber = nextVersion, request.ChangeNote })));

        await db.SaveChangesAsync(ct);
        return Result<KnowledgeDocumentDetailDto>.Success(ToDetailDto(doc, now));
    }

    /// <summary>
    /// Dual-layer authorized library browsing:
    /// - Developers see their own Active/Draft documents via developer scope.
    /// - Brokerages see ONLY Active, non-deleted, non-InternalOnly documents matching Dual-VIP rules
    ///   (evaluated WITHOUT IsSystemBypass so SQL Server RLS sec.KnowledgeIsolationPolicy ALSO enforces it!).
    /// </summary>
    public async Task<Result<PagedResult<KnowledgeDocumentSummaryDto>>> ListLibraryAsync(
        KnowledgeDocumentFilter filter,
        CancellationToken ct = default)
    {
        if (!tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company workspace authentication is required.");
        }

        if (tenantContext.CompanyType == CompanyType.Developer)
        {
            return await ListDeveloperDocumentsAsync(filter, ct);
        }

        if (tenantContext.CompanyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("COMPANY_ONLY", "Knowledge library is available to approved companies.");
        }

        var query = await BuildBrokerageAuthorizedQueryAsync(tenantContext.TenantId.Value, tenantContext.IsPlatformVip, ct);
        query = ApplyFilters(query, filter);
        return Result<PagedResult<KnowledgeDocumentSummaryDto>>.Success(await PaginateSummariesAsync(query, filter, ct));
    }

    public async Task<Result<KnowledgeDocumentDetailDto>> GetLibraryDocumentAsync(Guid documentId, CancellationToken ct = default)
    {
        if (!tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company workspace authentication is required.");
        }

        if (tenantContext.CompanyType == CompanyType.Developer)
        {
            return await GetDeveloperDocumentAsync(documentId, ct);
        }

        if (tenantContext.CompanyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("COMPANY_ONLY", "Knowledge library is available to approved companies.");
        }

        var baseQuery = await BuildBrokerageAuthorizedQueryAsync(tenantContext.TenantId.Value, tenantContext.IsPlatformVip, ct);
        var doc = await baseQuery
            .Include(d => d.Versions.Where(v => v.IsFileVerified && !v.IsDeleted))
            .FirstOrDefaultAsync(d => d.Id == documentId, ct);

        if (doc is null)
        {
            return Error.NotFound("KNOWLEDGE_DOC_NOT_FOUND", "Knowledge document not found.");
        }

        return Result<KnowledgeDocumentDetailDto>.Success(ToDetailDto(doc, clock.UtcNow));
    }

    public async Task<Result<KnowledgeDownloadUrlDto>> GetAuthorizedDownloadUrlAsync(
        Guid documentId,
        int? versionNumber,
        CancellationToken ct = default)
    {
        if (!tenantContext.TenantId.HasValue)
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company workspace authentication is required.");
        }

        IQueryable<KnowledgeDocument> query;
        if (tenantContext.CompanyType == CompanyType.Developer)
        {
            query = db.KnowledgeDocuments.AsNoTracking().Where(d => d.TenantId == tenantContext.TenantId.Value);
        }
        else if (tenantContext.CompanyType == CompanyType.Brokerage)
        {
            query = await BuildBrokerageAuthorizedQueryAsync(tenantContext.TenantId.Value, tenantContext.IsPlatformVip, ct);
        }
        else
        {
            return Error.Forbidden("COMPANY_ONLY", "Knowledge downloads are restricted to authorized companies.");
        }

        var doc = await query
            .Include(d => d.Versions.Where(v => v.IsFileVerified && !v.IsDeleted))
            .FirstOrDefaultAsync(d => d.Id == documentId, ct);

        if (doc is null)
        {
            return Error.NotFound("KNOWLEDGE_DOC_NOT_FOUND", "Knowledge document not found.");
        }

        var targetVersion = versionNumber.HasValue
            ? doc.Versions.FirstOrDefault(v => v.VersionNumber == versionNumber.Value && v.IsFileVerified && !string.IsNullOrWhiteSpace(v.StorageKey))
            : doc.Versions.Where(v => v.IsFileVerified && !string.IsNullOrWhiteSpace(v.StorageKey))
                .OrderByDescending(v => v.VersionNumber)
                .FirstOrDefault();

        if (targetVersion is null || string.IsNullOrWhiteSpace(targetVersion.StorageKey))
        {
            return Error.NotFound("KNOWLEDGE_FILE_NOT_FOUND", "No verified downloadable file exists for this document.");
        }

        var presigned = storage.CreateObjectDownloadUrl(targetVersion.StorageKey, clock.UtcNow);
        return Result<KnowledgeDownloadUrlDto>.Success(new KnowledgeDownloadUrlDto(
            doc.Id,
            targetVersion.VersionNumber,
            targetVersion.FileName ?? "document",
            targetVersion.ContentType ?? "application/octet-stream",
            targetVersion.FileSizeBytes,
            presigned.Url,
            presigned.ExpiresAtUtc));
    }

    /// <summary>
    /// Layer 1 LINQ predicate executed WITHOUT IsSystemBypass so Layer 2 SQL Server RLS
    /// (sec.KnowledgeIsolationPolicy) simultaneously validates every row.
    /// </summary>
    private async Task<IQueryable<KnowledgeDocument>> BuildBrokerageAuthorizedQueryAsync(
        Guid brokerageTenantId,
        bool isPlatformVip,
        CancellationToken ct)
    {
        var privateVipDevIds = (await vipReader.GetDevelopersGrantingPrivateVipAsync(brokerageTenantId, ct)).ToArray();

        return db.KnowledgeDocuments.AsNoTracking().IgnoreQueryFilters()
            .Where(d => !d.IsDeleted
                && d.Status == KnowledgeDocumentStatus.Active
                && (d.VisibilityMode == KnowledgeVisibilityMode.PublicApprovedBrokerages
                    || (d.VisibilityMode == KnowledgeVisibilityMode.MyVipPartnersOnly && privateVipDevIds.Contains(d.TenantId))
                    || (d.VisibilityMode == KnowledgeVisibilityMode.PlatformVipOnly && isPlatformVip)));
    }

    private static IQueryable<KnowledgeDocument> ApplyFilters(
        IQueryable<KnowledgeDocument> query,
        KnowledgeDocumentFilter filter)
    {
        if (filter.DeveloperId.HasValue)
        {
            query = query.Where(d => d.TenantId == filter.DeveloperId.Value);
        }

        if (filter.ProjectId.HasValue)
        {
            query = query.Where(d => d.ProjectId == filter.ProjectId.Value);
        }

        if (filter.Category.HasValue)
        {
            query = query.Where(d => d.Category == filter.Category.Value);
        }

        if (filter.VisibilityMode.HasValue)
        {
            query = query.Where(d => d.VisibilityMode == filter.VisibilityMode.Value);
        }

        if (filter.Status.HasValue)
        {
            query = query.Where(d => d.Status == filter.Status.Value);
        }

        if (filter.AiSourceOnly == true)
        {
            query = query.Where(d => d.IsAiSourceEnabled);
        }

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var term = filter.Search.Trim();
            query = query.Where(d =>
                d.Title.Contains(term)
                || (d.Description != null && d.Description.Contains(term))
                || (d.TagsCsv != null && d.TagsCsv.Contains(term))
                || (d.FaqQuestion != null && d.FaqQuestion.Contains(term))
                || (d.ProjectName != null && d.ProjectName.Contains(term)));
        }

        return query;
    }

    private static async Task<PagedResult<KnowledgeDocumentSummaryDto>> PaginateSummariesAsync(
        IQueryable<KnowledgeDocument> query,
        KnowledgeDocumentFilter filter,
        CancellationToken ct)
    {
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, MaxPageSize);
        var total = await query.CountAsync(ct);

        var items = await query
            .OrderByDescending(d => d.UpdatedAtUtc ?? d.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(d => new KnowledgeDocumentSummaryDto(
                d.Id,
                d.TenantId,
                d.DeveloperName,
                d.Title,
                d.Description,
                d.Category,
                d.ProjectId,
                d.ProjectName,
                d.UnitId,
                d.UnitCode,
                d.VisibilityMode,
                d.Status,
                d.IsAiSourceEnabled,
                d.LanguageCode,
                d.TagsCsv,
                d.FaqQuestion,
                d.FaqAnswer != null && d.FaqAnswer.Length > 200 ? d.FaqAnswer.Substring(0, 200) : d.FaqAnswer,
                d.CurrentVersionNumber,
                d.CurrentFileName,
                d.CurrentContentType,
                d.CurrentFileSizeBytes,
                d.CurrentFileVerified && d.CurrentStorageKey != null,
                d.PublishedAtUtc,
                d.CreatedAtUtc,
                d.UpdatedAtUtc))
            .ToListAsync(ct);

        return new PagedResult<KnowledgeDocumentSummaryDto>(items, total, page, pageSize);
    }

    private async Task<Result<(Guid? ProjectId, string? ProjectName, Guid? UnitId, string? UnitCode)>> ResolveProjectAndUnitAsync(
        Guid devId,
        Guid? projectId,
        Guid? unitId,
        CancellationToken ct)
    {
        string? projectName = null;
        string? unitCode = null;
        var resolvedProjectId = projectId;

        if (unitId.HasValue)
        {
            var unitRes = await catalogLookup.GetDeveloperUnitAsync(devId, unitId.Value, ct);
            if (unitRes.IsFailure)
            {
                return unitRes.Error;
            }

            unitCode = unitRes.Value!.UnitCode;
            resolvedProjectId ??= unitRes.Value.ProjectId;
            if (resolvedProjectId != unitRes.Value.ProjectId)
            {
                return Error.Validation("UNIT_PROJECT_MISMATCH", "The selected unit does not belong to the selected project.");
            }

            projectName = unitRes.Value.ProjectName;
        }
        else if (resolvedProjectId.HasValue)
        {
            var projRes = await catalogLookup.GetDeveloperProjectAsync(devId, resolvedProjectId.Value, ct);
            if (projRes.IsFailure)
            {
                return projRes.Error;
            }

            projectName = projRes.Value!.ProjectName;
        }

        return (resolvedProjectId, projectName, unitId, unitCode);
    }

    private async Task<string> ResolveActorNameAsync(Guid userId, CancellationToken ct)
        => await staffLookup.GetUserFullNameAsync(userId, ct) ?? "Developer Staff";

    private KnowledgeDocumentDetailDto ToDetailDto(KnowledgeDocument doc, DateTime utcNow)
    {
        string? downloadUrl = null;
        DateTime? downloadExp = null;
        if (doc.CurrentFileVerified && !string.IsNullOrWhiteSpace(doc.CurrentStorageKey))
        {
            var presigned = storage.CreateObjectDownloadUrl(doc.CurrentStorageKey, utcNow);
            downloadUrl = presigned.Url;
            downloadExp = presigned.ExpiresAtUtc;
        }

        var versions = doc.Versions
            .Where(v => !v.IsDeleted && v.IsFileVerified)
            .OrderByDescending(v => v.VersionNumber)
            .Select(v => new KnowledgeDocumentVersionDto(
                v.Id,
                v.VersionNumber,
                v.ChangeNote,
                v.FileName,
                v.ContentType,
                v.FileSizeBytes,
                v.IsFileVerified,
                v.TextContentSnapshot,
                v.UploadedByDisplayName,
                v.PublishedAtUtc))
            .ToList();

        return new KnowledgeDocumentDetailDto(
            ToSummaryDto(doc),
            doc.FaqAnswer,
            downloadUrl,
            downloadExp,
            versions,
            doc.RowVersion);
    }

    private static KnowledgeDocumentSummaryDto ToSummaryDto(KnowledgeDocument d) => new(
        d.Id,
        d.TenantId,
        d.DeveloperName,
        d.Title,
        d.Description,
        d.Category,
        d.ProjectId,
        d.ProjectName,
        d.UnitId,
        d.UnitCode,
        d.VisibilityMode,
        d.Status,
        d.IsAiSourceEnabled,
        d.LanguageCode,
        d.TagsCsv,
        d.FaqQuestion,
        d.FaqAnswer is { Length: > 200 } ans ? ans[..200] : d.FaqAnswer,
        d.CurrentVersionNumber,
        d.CurrentFileName,
        d.CurrentContentType,
        d.CurrentFileSizeBytes,
        d.CurrentFileVerified && !string.IsNullOrWhiteSpace(d.CurrentStorageKey),
        d.PublishedAtUtc,
        d.CreatedAtUtc,
        d.UpdatedAtUtc);
}

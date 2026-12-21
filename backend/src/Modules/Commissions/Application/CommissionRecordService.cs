using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Commissions.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Commissions.Application;

public interface ICommissionRecordService
{
    Task<Result<CommissionOverviewSummaryDto>> GetSummaryAsync(CancellationToken ct = default);
    Task<Result<PagedResult<CommissionRecordSummaryDto>>> ListRecordsAsync(CommissionRecordFilter filter, CancellationToken ct = default);
    Task<Result<CommissionRecordDetailDto>> GetRecordDetailAsync(Guid recordId, CancellationToken ct = default);
    Task<Result<CommissionRecordDetailDto>> CreateRecordAsync(CreateCommissionRecordRequest request, CancellationToken ct = default);
    Task<Result<CommissionRecordSummaryDto>> UpdateRecordAsync(Guid recordId, UpdateCommissionRecordRequest request, CancellationToken ct = default);
    Task<Result<CommissionRecordSummaryDto>> TransitionStatusAsync(Guid recordId, TransitionCommissionStatusRequest request, CancellationToken ct = default);
    Task<Result<CommissionRecordDetailDto>> RecordPaymentAsync(Guid recordId, RecordCommissionPaymentRequest request, CancellationToken ct = default);
    Task<Result<string>> ExportCsvAsync(CommissionRecordFilter filter, CancellationToken ct = default);
}

internal sealed record CommissionNotificationOutboxDomainEvent(CommissionNotificationOutboxPayload Payload) : IDomainEvent
{
    public Guid EventId => Payload.EventId;
    public DateTime OccurredAtUtc => Payload.OccurredAtUtc;
    public string EventType => CommissionOutboxEventTypes.CommissionNotificationDispatch;
}

/// <summary>
/// Manages Commission Records, Eligibility/Approval transitions, Partial/Full Payouts (DECIMAL(18,2)),
/// Immutable History, Safe CSV Export, and Read-Only Disclosed Brokerage views (FR-26 + BR-06 + BR-13).
/// </summary>
public sealed class CommissionRecordService(
    CommissionsDbContext db,
    CommissionPlanService planService,
    ICrmDealCommissionReader dealReader,
    IBrokerageTeamScopeReader teamScopeReader,
    ICrmAudienceReader crmAudience,
    IPermissionEvaluator permissionEvaluator,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : ICommissionRecordService
{
    private const int MaxPageSize = 100;

    public async Task<Result<CommissionOverviewSummaryDto>> GetSummaryAsync(CancellationToken ct = default)
    {
        var scopeRes = await BuildScopedQueryAsync(ct);
        if (scopeRes.IsFailure) return scopeRes.Error;

        var rows = await scopeRes.Value!.Query
            .Select(r => new
            {
                r.Status,
                r.TotalCommissionAmount,
                r.PaidAmount,
                r.RemainingAmount,
                r.CurrencyCode
            })
            .ToListAsync(ct);

        var activeRows = rows.Where(r => r.Status != CommissionStatus.Cancelled).ToList();
        var currency = activeRows.FirstOrDefault()?.CurrencyCode ?? rows.FirstOrDefault()?.CurrencyCode ?? "EGP";

        return new CommissionOverviewSummaryDto(
            TotalRecords: rows.Count,
            PendingCount: rows.Count(r => r.Status == CommissionStatus.Pending),
            EligibleCount: rows.Count(r => r.Status == CommissionStatus.Eligible),
            ApprovedCount: rows.Count(r => r.Status == CommissionStatus.Approved),
            PartiallyPaidCount: rows.Count(r => r.Status == CommissionStatus.PartiallyPaid),
            PaidCount: rows.Count(r => r.Status == CommissionStatus.Paid),
            CancelledCount: rows.Count(r => r.Status == CommissionStatus.Cancelled),
            TotalCommissionAmount: CommissionRecord.RoundMoney(activeRows.Sum(r => r.TotalCommissionAmount)),
            TotalPaidAmount: CommissionRecord.RoundMoney(activeRows.Sum(r => r.PaidAmount)),
            TotalRemainingAmount: CommissionRecord.RoundMoney(activeRows.Sum(r => r.RemainingAmount)),
            CurrencyCode: currency);
    }

    public async Task<Result<PagedResult<CommissionRecordSummaryDto>>> ListRecordsAsync(CommissionRecordFilter filter, CancellationToken ct = default)
    {
        var scopeRes = await BuildScopedQueryAsync(ct);
        if (scopeRes.IsFailure) return scopeRes.Error;

        var (query, isDeveloper) = scopeRes.Value!;
        query = ApplyFilter(query, filter);

        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, MaxPageSize);
        var total = await query.CountAsync(ct);

        var items = await query
            .OrderByDescending(r => r.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new CommissionRecordSummaryDto(
                r.Id, r.ReferenceCode, r.DealId, r.DealReference,
                r.DeveloperTenantId, r.DeveloperName, r.BrokerageTenantId, r.BrokerageName,
                r.BrokerUserId, r.BrokerDisplayName, r.ProjectId, r.ProjectName, r.UnitId, r.UnitCode,
                isDeveloper ? r.AppliedPlanName : null,
                r.AppliedRuleSummary,
                r.DealValue, r.CalculationType, r.AppliedRatePercent,
                r.BaseCommissionAmount, r.BonusAmount, r.TotalCommissionAmount,
                r.PaidAmount, r.RemainingAmount, r.CurrencyCode,
                r.Status, r.IsDisclosedToBrokerage,
                r.EligibilityNotes,
                isDeveloper ? r.InternalFinanceNotes : null,
                r.CancellationReason,
                r.EligibleAtUtc, r.ApprovedAtUtc, r.PaidInFullAtUtc, r.CreatedAtUtc, r.RowVersion))
            .ToListAsync(ct);

        return new PagedResult<CommissionRecordSummaryDto>(items, page, pageSize, total);
    }

    public async Task<Result<CommissionRecordDetailDto>> GetRecordDetailAsync(Guid recordId, CancellationToken ct = default)
    {
        var scopeRes = await BuildScopedQueryAsync(ct);
        if (scopeRes.IsFailure) return scopeRes.Error;

        var (query, isDeveloper) = scopeRes.Value!;
        var summary = await query
            .Where(r => r.Id == recordId)
            .Select(r => new CommissionRecordSummaryDto(
                r.Id, r.ReferenceCode, r.DealId, r.DealReference,
                r.DeveloperTenantId, r.DeveloperName, r.BrokerageTenantId, r.BrokerageName,
                r.BrokerUserId, r.BrokerDisplayName, r.ProjectId, r.ProjectName, r.UnitId, r.UnitCode,
                isDeveloper ? r.AppliedPlanName : null,
                r.AppliedRuleSummary,
                r.DealValue, r.CalculationType, r.AppliedRatePercent,
                r.BaseCommissionAmount, r.BonusAmount, r.TotalCommissionAmount,
                r.PaidAmount, r.RemainingAmount, r.CurrencyCode,
                r.Status, r.IsDisclosedToBrokerage,
                r.EligibilityNotes,
                isDeveloper ? r.InternalFinanceNotes : null,
                r.CancellationReason,
                r.EligibleAtUtc, r.ApprovedAtUtc, r.PaidInFullAtUtc, r.CreatedAtUtc, r.RowVersion))
            .FirstOrDefaultAsync(ct);

        if (summary is null)
        {
            return Error.NotFound("COMMISSION_RECORD_NOT_FOUND", "Commission record not found.");
        }

        var payments = await db.CommissionPayments.AsNoTracking()
            .Where(p => p.CommissionRecordId == recordId && (isDeveloper || p.IsDisclosedToBrokerage))
            .OrderByDescending(p => p.PaidAtUtc)
            .Select(p => new CommissionPaymentDto(
                p.Id, p.Amount, p.CurrencyCode, p.PaymentMethod, p.ReferenceNumber, p.PaidAtUtc,
                p.SharedNote,
                isDeveloper ? p.InternalFinanceNote : null,
                p.RecordedByDisplayName,
                p.CreatedAtUtc))
            .ToListAsync(ct);

        var history = await db.CommissionHistory.AsNoTracking()
            .Where(h => h.CommissionRecordId == recordId && (isDeveloper || !h.IsInternalOnly))
            .OrderByDescending(h => h.OccurredAtUtc)
            .Select(h => new CommissionHistoryItemDto(
                h.Id, h.ActorDisplayName, h.EventType, h.FromStatus, h.ToStatus,
                h.PreviousAmount, h.NewAmount, h.Summary, h.IsInternalOnly, h.OccurredAtUtc))
            .ToListAsync(ct);

        return new CommissionRecordDetailDto(summary, payments, history);
    }

    public async Task<Result<CommissionRecordDetailDto>> CreateRecordAsync(CreateCommissionRecordRequest request, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId, out var userId))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can create commission records.");
        }

        if (request.InitialStatus == CommissionStatus.Approved && !await HasPermissionAsync(P.Commissions.Approve, ct))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Missing 'commissions.approve' permission to create an already-approved commission.");
        }

        var dealRes = await dealReader.GetDeveloperDealSnapshotAsync(tenantId, request.DealId, ct);
        if (dealRes.IsFailure) return dealRes.Error;
        var deal = dealRes.Value!;

        var duplicateExists = await db.CommissionRecords.AsNoTracking()
            .AnyAsync(r => r.DeveloperTenantId == tenantId && r.DealId == deal.DealId && r.Status != CommissionStatus.Cancelled, ct);
        if (duplicateExists)
        {
            return Error.Conflict("COMMISSION_ALREADY_EXISTS_FOR_DEAL", "An active commission record already exists for this deal.");
        }

        var now = clock.UtcNow;
        var calc = request.UseAutoCalculation
            ? await planService.EvaluateForDealSnapshotAsync(tenantId, deal, now, ct)
            : null;

        var calcType = request.OverrideCalculationType ?? calc?.CalculationType ?? CommissionCalculationType.Percentage;
        var rate = request.OverrideRatePercent ?? calc?.AppliedRatePercent;
        decimal baseAmount;
        if (request.OverrideBaseAmount.HasValue)
        {
            baseAmount = CommissionRecord.RoundMoney(request.OverrideBaseAmount.Value);
        }
        else if (calcType == CommissionCalculationType.Percentage && request.OverrideRatePercent.HasValue)
        {
            baseAmount = CommissionRecord.RoundMoney(deal.DealValue * (request.OverrideRatePercent.Value / 100m));
        }
        else
        {
            baseAmount = calc?.BaseAmount ?? 0m;
        }

        var bonusAmount = request.OverrideBonusAmount.HasValue
            ? CommissionRecord.RoundMoney(request.OverrideBonusAmount.Value)
            : calc?.BonusAmount ?? 0m;

        var ruleSummary = request.OverrideBaseAmount.HasValue || request.OverrideRatePercent.HasValue
            ? (rate.HasValue ? $"Developer Custom ({rate.Value:0.##}%)" : "Developer Custom Amount")
            : (calc?.RuleSummary ?? "Manual Entry");

        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? "Finance Officer";
        var refCode = GenerateReference("COM", now);

        var record = CommissionRecord.Create(
            refCode, deal.DealId, deal.DealReference,
            deal.DeveloperTenantId, deal.DeveloperName,
            deal.BrokerageTenantId, deal.BrokerageName,
            deal.BrokerUserId, deal.BrokerDisplayName,
            deal.ProjectId, deal.ProjectName, deal.UnitId, deal.UnitCode,
            calc?.MatchedPlanId, calc?.MatchedPlanName, calc?.MatchedBaseRuleId, ruleSummary,
            deal.DealValue, calcType, rate, baseAmount, bonusAmount, deal.CurrencyCode,
            request.InitialStatus, request.IsDisclosedToBrokerage,
            request.EligibilityNotes, request.InternalFinanceNotes, userId, now);

        db.CommissionRecords.Add(record);
        db.CommissionHistory.Add(CommissionHistory.Create(
            record.Id, tenantId, deal.BrokerageTenantId, userId, actorName,
            "COMMISSION_CREATED", null, record.Status, null, record.TotalCommissionAmount,
            $"Commission {refCode} created for Deal {deal.DealReference} ({record.TotalCommissionAmount:N2} {record.CurrencyCode}).",
            isInternalOnly: !record.IsDisclosedToBrokerage, now));

        db.ActivityLogs.Add(ActivityLog.Create(
            tenantId, userId, tenantContext.ActorType, "COMMISSION_CREATED", nameof(CommissionRecord), record.Id.ToString(),
            $"Created commission {refCode} ({record.TotalCommissionAmount:N2} {record.CurrencyCode}) for Deal {deal.DealReference}.", now));

        db.AddAuditEntry(clock, new AuditEntry(
            "COMMISSION_CREATED", nameof(CommissionRecord), record.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { record.ReferenceCode, record.DealReference, record.TotalCommissionAmount, record.Status, record.IsDisclosedToBrokerage })));

        if (record.IsDisclosedToBrokerage && record.BrokerageTenantId != tenantId)
        {
            QueueBrokerageNotification(record, now,
                titleEn: $"Commission Recorded: {record.ReferenceCode}",
                titleAr: $"تم تسجيل عمولة جديدة: {record.ReferenceCode}",
                bodyEn: $"{record.DeveloperName} logged {record.TotalCommissionAmount:N2} {record.CurrencyCode} for Deal {record.DealReference} ({record.Status}).",
                bodyAr: $"سجّلت {record.DeveloperName} عمولة بقيمة {record.TotalCommissionAmount:N2} {record.CurrencyCode} للصفقة {record.DealReference}.",
                highPriority: record.Status == CommissionStatus.Approved);
        }

        await db.SaveChangesAsync(ct);
        return await GetRecordDetailAsync(record.Id, ct);
    }

    public async Task<Result<CommissionRecordSummaryDto>> UpdateRecordAsync(Guid recordId, UpdateCommissionRecordRequest request, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId, out var userId))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can update commission records.");
        }

        var record = await db.CommissionRecords
            .Include(r => r.Payments)
            .FirstOrDefaultAsync(r => r.Id == recordId && r.DeveloperTenantId == tenantId, ct);
        if (record is null) return Error.NotFound("COMMISSION_RECORD_NOT_FOUND", "Commission record not found.");

        if (record.Status is CommissionStatus.Paid or CommissionStatus.Cancelled)
        {
            return Error.Conflict("COMMISSION_CLOSED", "Paid or cancelled commission records cannot be modified.");
        }

        if (request.RowVersion is { Length: > 0 } && !record.RowVersion.AsSpan().SequenceEqual(request.RowVersion))
        {
            return Error.Conflict("COMMISSION_CONCURRENCY_CONFLICT", "This commission record was modified by a colleague.");
        }

        var prevTotal = record.TotalCommissionAmount;
        if (!record.TryAdjustTerms(
            request.BaseCommissionAmount,
            request.BonusAmount,
            request.AppliedRatePercent,
            request.IsDisclosedToBrokerage,
            request.EligibilityNotes,
            request.InternalFinanceNotes))
        {
            return Error.Validation("COMMISSION_BELOW_PAID", "Adjusted total commission cannot be less than the amount already paid.");
        }

        foreach (var p in record.Payments)
        {
            p.SetDisclosure(record.IsDisclosedToBrokerage);
        }

        var now = clock.UtcNow;
        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? "Finance Officer";

        db.CommissionHistory.Add(CommissionHistory.Create(
            record.Id, tenantId, record.BrokerageTenantId, userId, actorName,
            "COMMISSION_TERMS_UPDATED", record.Status, record.Status, prevTotal, record.TotalCommissionAmount,
            $"Updated total commission from {prevTotal:N2} to {record.TotalCommissionAmount:N2} {record.CurrencyCode}.",
            isInternalOnly: !record.IsDisclosedToBrokerage, now));

        db.AddAuditEntry(clock, new AuditEntry(
            "COMMISSION_UPDATED", nameof(CommissionRecord), record.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { Total = prevTotal }),
            NewValuesJson: AuditJson.Serialize(new { Total = record.TotalCommissionAmount, record.IsDisclosedToBrokerage })));

        await db.SaveChangesAsync(ct);
        return MapSummary(record, isDeveloper: true);
    }

    public async Task<Result<CommissionRecordSummaryDto>> TransitionStatusAsync(Guid recordId, TransitionCommissionStatusRequest request, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId, out var userId))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can approve or change commission status.");
        }

        if (request.TargetStatus == CommissionStatus.Approved && !await HasPermissionAsync(P.Commissions.Approve, ct))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Missing required permission 'commissions.approve'.");
        }

        var record = await db.CommissionRecords
            .FirstOrDefaultAsync(r => r.Id == recordId && r.DeveloperTenantId == tenantId, ct);
        if (record is null) return Error.NotFound("COMMISSION_RECORD_NOT_FOUND", "Commission record not found.");

        if (request.RowVersion is { Length: > 0 } && !record.RowVersion.AsSpan().SequenceEqual(request.RowVersion))
        {
            return Error.Conflict("COMMISSION_CONCURRENCY_CONFLICT", "This commission record was modified by a colleague.");
        }

        if (record.Status == CommissionStatus.Paid)
        {
            return Error.Conflict("COMMISSION_ALREADY_PAID", "A fully paid commission cannot change status.");
        }

        if (record.Status == CommissionStatus.Cancelled)
        {
            return Error.Conflict("COMMISSION_ALREADY_CANCELLED", "A cancelled commission cannot be reopened.");
        }

        var now = clock.UtcNow;
        var prev = record.Status;

        if (request.TargetStatus == CommissionStatus.Eligible)
        {
            record.MarkEligible(now);
        }
        else if (request.TargetStatus == CommissionStatus.Approved)
        {
            record.MarkApproved(userId, now);
        }
        else if (request.TargetStatus == CommissionStatus.Cancelled)
        {
            if (record.PaidAmount > 0m)
            {
                return Error.Conflict("COMMISSION_HAS_PAYMENTS", "Cannot cancel a commission record that already has recorded payments.");
            }

            record.MarkCancelled(request.Reason!, now);
        }

        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? "Finance Officer";

        db.CommissionHistory.Add(CommissionHistory.Create(
            record.Id, tenantId, record.BrokerageTenantId, userId, actorName,
            "COMMISSION_STATUS_CHANGED", prev, record.Status, null, null,
            request.TargetStatus == CommissionStatus.Cancelled
                ? $"Cancelled commission ({prev} -> Cancelled): {request.Reason}"
                : $"Status changed: {prev} -> {record.Status}.",
            isInternalOnly: !record.IsDisclosedToBrokerage, now));

        db.AddAuditEntry(clock, new AuditEntry(
            "COMMISSION_STATUS_CHANGED", nameof(CommissionRecord), record.Id.ToString(),
            PreviousValuesJson: AuditJson.Serialize(new { Status = prev }),
            NewValuesJson: AuditJson.Serialize(new { record.Status, request.Reason })));

        if (record.IsDisclosedToBrokerage && record.BrokerageTenantId != tenantId)
        {
            QueueBrokerageNotification(record, now,
                titleEn: $"Commission {record.ReferenceCode}: {record.Status}",
                titleAr: $"تحديث حالة العمولة {record.ReferenceCode}",
                bodyEn: $"{record.DeveloperName} updated commission {record.ReferenceCode} for {record.ProjectName} to {record.Status}.",
                bodyAr: $"حدّثت {record.DeveloperName} حالة العمولة {record.ReferenceCode} على مشروع {record.ProjectName}.",
                highPriority: record.Status == CommissionStatus.Approved);
        }

        await db.SaveChangesAsync(ct);
        return MapSummary(record, isDeveloper: true);
    }

    public async Task<Result<CommissionRecordDetailDto>> RecordPaymentAsync(Guid recordId, RecordCommissionPaymentRequest request, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId, out var userId))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can record commission payouts.");
        }

        var record = await db.CommissionRecords
            .FirstOrDefaultAsync(r => r.Id == recordId && r.DeveloperTenantId == tenantId, ct);
        if (record is null) return Error.NotFound("COMMISSION_RECORD_NOT_FOUND", "Commission record not found.");

        if (request.RowVersion is { Length: > 0 } && !record.RowVersion.AsSpan().SequenceEqual(request.RowVersion))
        {
            return Error.Conflict("COMMISSION_CONCURRENCY_CONFLICT", "This commission record was modified by a colleague.");
        }

        if (record.Status is not (CommissionStatus.Approved or CommissionStatus.PartiallyPaid))
        {
            return Error.Conflict("COMMISSION_NOT_PAYABLE", "Commission must be Approved (or PartiallyPaid) before recording a payout.");
        }

        var roundedAmount = CommissionRecord.RoundMoney(request.Amount);
        if (roundedAmount > record.RemainingAmount)
        {
            return Error.Validation("PAYMENT_EXCEEDS_REMAINING",
                $"Payment amount ({roundedAmount:N2}) exceeds remaining balance ({record.RemainingAmount:N2} {record.CurrencyCode}).");
        }

        var now = clock.UtcNow;
        var paidAt = request.PaidAtUtc ?? now;
        var prevStatus = record.Status;
        var prevPaid = record.PaidAmount;

        var (_, actorNameRaw) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actorNameRaw ?? "Finance Officer";

        var payment = CommissionPayment.Create(
            record.Id, tenantId, record.BrokerageTenantId, record.IsDisclosedToBrokerage,
            roundedAmount, record.CurrencyCode, request.PaymentMethod, request.ReferenceNumber,
            paidAt, request.SharedNote, request.InternalFinanceNote, userId, actorName);

        record.ApplyPayment(roundedAmount, paidAt);
        db.CommissionPayments.Add(payment);

        db.CommissionHistory.Add(CommissionHistory.Create(
            record.Id, tenantId, record.BrokerageTenantId, userId, actorName,
            "COMMISSION_PAYMENT_RECORDED", prevStatus, record.Status, prevPaid, record.PaidAmount,
            $"Recorded payout of {roundedAmount:N2} {record.CurrencyCode} via {request.PaymentMethod} (Ref: {payment.ReferenceNumber}). Remaining: {record.RemainingAmount:N2}.",
            isInternalOnly: !record.IsDisclosedToBrokerage, now));

        db.ActivityLogs.Add(ActivityLog.Create(
            tenantId, userId, tenantContext.ActorType, "COMMISSION_PAYMENT_RECORDED", nameof(CommissionRecord), record.Id.ToString(),
            $"Paid {roundedAmount:N2} {record.CurrencyCode} on {record.ReferenceCode} (Remaining {record.RemainingAmount:N2}).", now));

        db.AddAuditEntry(clock, new AuditEntry(
            "COMMISSION_PAYMENT_RECORDED", nameof(CommissionPayment), payment.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new { record.ReferenceCode, payment.Amount, payment.PaymentMethod, payment.ReferenceNumber, record.RemainingAmount, record.Status })));

        if (record.IsDisclosedToBrokerage && record.BrokerageTenantId != tenantId)
        {
            QueueBrokerageNotification(record, now,
                titleEn: $"Commission Payout Recorded: {roundedAmount:N2} {record.CurrencyCode}",
                titleAr: $"تم تسجيل دفعة عمولة: {roundedAmount:N2} {record.CurrencyCode}",
                bodyEn: $"{record.DeveloperName} logged a payout (Ref: {payment.ReferenceNumber}) on {record.ReferenceCode}. Remaining: {record.RemainingAmount:N2}.",
                bodyAr: $"سجّلت {record.DeveloperName} دفعة عمولة (مرجع: {payment.ReferenceNumber}) للعمولة {record.ReferenceCode}. المتبقي: {record.RemainingAmount:N2}.",
                highPriority: true);
        }

        await db.SaveChangesAsync(ct);
        return await GetRecordDetailAsync(record.Id, ct);
    }

    public async Task<Result<string>> ExportCsvAsync(CommissionRecordFilter filter, CancellationToken ct = default)
    {
        if (!TryGetDeveloperCaller(out var tenantId, out _))
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer company can export commissions.");
        }

        var query = ApplyFilter(db.CommissionRecords.AsNoTracking().Where(r => r.DeveloperTenantId == tenantId), filter);
        var rows = await query
            .OrderByDescending(r => r.CreatedAtUtc)
            .Take(2000)
            .Select(r => new
            {
                r.ReferenceCode, r.DealReference, r.BrokerageName, r.BrokerDisplayName,
                r.ProjectName, r.UnitCode, r.DealValue, r.AppliedRatePercent,
                r.BaseCommissionAmount, r.BonusAmount, r.TotalCommissionAmount,
                r.PaidAmount, r.RemainingAmount, r.CurrencyCode, r.Status, r.CreatedAtUtc
            })
            .ToListAsync(ct);

        var sb = new StringBuilder();
        sb.AppendLine("ReferenceCode,DealReference,Brokerage,Broker,Project,Unit,DealValue,RatePercent,BaseAmount,BonusAmount,TotalCommission,PaidAmount,RemainingAmount,Currency,Status,CreatedAtUtc");
        foreach (var r in rows)
        {
            sb.AppendLine(string.Join(',',
                CsvSafe(r.ReferenceCode),
                CsvSafe(r.DealReference),
                CsvSafe(r.BrokerageName),
                CsvSafe(r.BrokerDisplayName),
                CsvSafe(r.ProjectName),
                CsvSafe(r.UnitCode ?? ""),
                r.DealValue.ToString("F2", CultureInfo.InvariantCulture),
                r.AppliedRatePercent?.ToString("F2", CultureInfo.InvariantCulture) ?? "",
                r.BaseCommissionAmount.ToString("F2", CultureInfo.InvariantCulture),
                r.BonusAmount.ToString("F2", CultureInfo.InvariantCulture),
                r.TotalCommissionAmount.ToString("F2", CultureInfo.InvariantCulture),
                r.PaidAmount.ToString("F2", CultureInfo.InvariantCulture),
                r.RemainingAmount.ToString("F2", CultureInfo.InvariantCulture),
                CsvSafe(r.CurrencyCode),
                r.Status.ToString(),
                r.CreatedAtUtc.ToString("O", CultureInfo.InvariantCulture)));
        }

        db.AddAuditEntry(clock, new AuditEntry(
            "COMMISSIONS_EXPORTED_CSV", nameof(CommissionRecord), tenantId.ToString(),
            NewValuesJson: AuditJson.Serialize(new { RowCount = rows.Count })));
        await db.SaveChangesAsync(ct);

        return sb.ToString();
    }

    private async Task<Result<(IQueryable<CommissionRecord> Query, bool IsDeveloper)>> BuildScopedQueryAsync(CancellationToken ct)
    {
        if (tenantContext.ActorType != ActorType.CompanyEmployee
            || !tenantContext.TenantId.HasValue
            || !tenantContext.UserId.HasValue
            || tenantContext.CompanyType is not (CompanyType.Developer or CompanyType.Brokerage))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Commissions are accessible only to authorized company employees.");
        }

        var tenantId = tenantContext.TenantId.Value;
        var userId = tenantContext.UserId.Value;
        var isDeveloper = tenantContext.CompanyType == CompanyType.Developer;

        var required = isDeveloper ? P.Commissions.View : P.Pipeline.CommissionsView;
        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(
            userId, tenantId, tenantContext.ActorType, tenantContext.CompanyType, ct);
        if (effective is null || !effective.Permissions.Contains(required))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", $"Missing required permission '{required}'.");
        }

        if (isDeveloper)
        {
            return (db.CommissionRecords.AsNoTracking().Where(r => r.DeveloperTenantId == tenantId), true);
        }

        // Brokerage: strictly disclosed records + server-enforced Own/Team/Company DataScope!
        var baseQuery = db.CommissionRecords.AsNoTracking()
            .Where(r => r.BrokerageTenantId == tenantId && r.IsDisclosedToBrokerage);

        if (effective.DataScope == DataScope.Company)
        {
            return (baseQuery, false);
        }

        var members = await teamScopeReader.GetScopedMembersAsync(tenantId, userId, effective.DataScope, effective.TeamId, ct);
        var allowedIds = members.Select(m => m.UserId).ToHashSet();
        allowedIds.Add(userId);
        return (baseQuery.Where(r => allowedIds.Contains(r.BrokerUserId)), false);
    }

    private static IQueryable<CommissionRecord> ApplyFilter(IQueryable<CommissionRecord> q, CommissionRecordFilter f)
    {
        if (f.DeveloperId.HasValue) q = q.Where(r => r.DeveloperTenantId == f.DeveloperId.Value);
        if (f.BrokerageId.HasValue) q = q.Where(r => r.BrokerageTenantId == f.BrokerageId.Value);
        if (f.ProjectId.HasValue) q = q.Where(r => r.ProjectId == f.ProjectId.Value);
        if (f.DealId.HasValue) q = q.Where(r => r.DealId == f.DealId.Value);
        if (f.Status.HasValue) q = q.Where(r => r.Status == f.Status.Value);
        if (!string.IsNullOrWhiteSpace(f.Search))
        {
            var term = f.Search.Trim().ToLowerInvariant();
            q = q.Where(r =>
                r.ReferenceCode.ToLower().Contains(term)
                || r.DealReference.ToLower().Contains(term)
                || r.BrokerageName.ToLower().Contains(term)
                || r.DeveloperName.ToLower().Contains(term)
                || r.ProjectName.ToLower().Contains(term)
                || (r.UnitCode != null && r.UnitCode.ToLower().Contains(term)));
        }

        return q;
    }

    private void QueueBrokerageNotification(
        CommissionRecord record, DateTime utcNow,
        string titleEn, string titleAr, string bodyEn, string bodyAr, bool highPriority)
    {
        db.AddOutboxEvent(new CommissionNotificationOutboxDomainEvent(new CommissionNotificationOutboxPayload(
            Guid.CreateVersion7(),
            utcNow,
            record.DeveloperTenantId,
            record.BrokerageTenantId,
            record.BrokerUserId,
            highPriority,
            titleEn,
            titleAr,
            bodyEn,
            bodyAr,
            $"/portal/commissions?recordId={record.Id}",
            record.Id)), record.DeveloperTenantId);
    }

    private bool TryGetDeveloperCaller(out Guid tenantId, out Guid userId)
    {
        tenantId = Guid.Empty;
        userId = Guid.Empty;
        if (tenantContext.ActorType != ActorType.CompanyEmployee
            || tenantContext.CompanyType != CompanyType.Developer
            || !tenantContext.TenantId.HasValue
            || !tenantContext.UserId.HasValue)
        {
            return false;
        }

        tenantId = tenantContext.TenantId.Value;
        userId = tenantContext.UserId.Value;
        return true;
    }

    private async Task<bool> HasPermissionAsync(string key, CancellationToken ct)
    {
        if (!tenantContext.UserId.HasValue) return false;
        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(
            tenantContext.UserId.Value, tenantContext.TenantId, tenantContext.ActorType, tenantContext.CompanyType, ct);
        return effective is not null && effective.Permissions.Contains(key);
    }

    private static string GenerateReference(string prefix, DateTime utcNow)
    {
        Span<byte> bytes = stackalloc byte[3];
        RandomNumberGenerator.Fill(bytes);
        return $"{prefix}-{utcNow:yyyyMMdd}-{Convert.ToHexString(bytes)}";
    }

    /// <summary>Neutralizes CSV Formula Injection (=, +, -, @, tab, CR) before RFC-4180 quoting.</summary>
    public static string CsvSafe(string? raw)
    {
        var value = raw ?? string.Empty;
        if (value.Length > 0 && value[0] is '=' or '+' or '-' or '@' or '\t' or '\r')
        {
            value = "'" + value;
        }
        return $"\"{value.Replace("\"", "\"\"", StringComparison.Ordinal)}\"";
    }

    private static CommissionRecordSummaryDto MapSummary(CommissionRecord r, bool isDeveloper) => new(
        r.Id, r.ReferenceCode, r.DealId, r.DealReference,
        r.DeveloperTenantId, r.DeveloperName, r.BrokerageTenantId, r.BrokerageName,
        r.BrokerUserId, r.BrokerDisplayName, r.ProjectId, r.ProjectName, r.UnitId, r.UnitCode,
        isDeveloper ? r.AppliedPlanName : null,
        r.AppliedRuleSummary,
        r.DealValue, r.CalculationType, r.AppliedRatePercent,
        r.BaseCommissionAmount, r.BonusAmount, r.TotalCommissionAmount,
        r.PaidAmount, r.RemainingAmount, r.CurrencyCode,
        r.Status, r.IsDisclosedToBrokerage,
        r.EligibilityNotes,
        isDeveloper ? r.InternalFinanceNotes : null,
        r.CancellationReason,
        r.EligibleAtUtc, r.ApprovedAtUtc, r.PaidInFullAtUtc, r.CreatedAtUtc, r.RowVersion);
}

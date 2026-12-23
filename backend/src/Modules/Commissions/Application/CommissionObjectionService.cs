using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Commissions.Domain;
using Platform.Modules.Commissions.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Commissions.Application;

public sealed record ObjectionTextRequest(string Text);

public sealed record CommissionObjectionDto(
    Guid Id, string OpenedByName, string Message, DateTime CreatedAtUtc, string? Reply, string? RepliedByName, DateTime? RepliedAtUtc);

public sealed class ObjectionTextValidator : AbstractValidator<ObjectionTextRequest>
{
    public ObjectionTextValidator() => RuleFor(x => x.Text).NotEmpty().MinimumLength(5).MaximumLength(CommissionObjection.MaxLength);
}

public interface ICommissionObjectionService
{
    Task<Result<IReadOnlyList<CommissionObjectionDto>>> ListAsync(Guid recordId, CancellationToken ct = default);
    Task<Result<CommissionObjectionDto>> OpenAsync(Guid recordId, ObjectionTextRequest request, CancellationToken ct = default);
    Task<Result<CommissionObjectionDto>> AnswerAsync(Guid objectionId, ObjectionTextRequest request, CancellationToken ct = default);
}

public sealed class CommissionObjectionService(
    CommissionsDbContext db, CommissionRecordService records, ICrmAudienceReader people, ITenantContext caller, IDateTimeProvider clock) : ICommissionObjectionService
{
    private static readonly Error RecordNotFound = Error.NotFound("COMMISSION_RECORD_NOT_FOUND", "Commission record not found.");
    private static readonly Error AlreadyOpen = Error.Conflict("OBJECTION_ALREADY_OPEN", "There is already an objection waiting for an answer on this commission.");

    public async Task<Result<IReadOnlyList<CommissionObjectionDto>>> ListAsync(Guid recordId, CancellationToken ct = default)
    {
        if (await FindRecordAsync(recordId, ct) is null)
        {
            return RecordNotFound;
        }

        var items = await db.CommissionObjections.AsNoTracking()
            .Where(o => o.CommissionRecordId == recordId)
            .OrderByDescending(o => o.CreatedAtUtc)
            .Take(50)
            .Select(o => ToDto(o))
            .ToListAsync(ct);
        return Result<IReadOnlyList<CommissionObjectionDto>>.Success(items);
    }

    public async Task<Result<CommissionObjectionDto>> OpenAsync(Guid recordId, ObjectionTextRequest request, CancellationToken ct = default)
    {
        if (!caller.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only the brokerage can object to a commission.");
        }

        if (await FindRecordAsync(recordId, ct) is not { } record)
        {
            return RecordNotFound;
        }

        var objection = CommissionObjection.Open(record, userId, await NameAsync(tenantId, userId, ct), request.Text, clock.UtcNow);
        db.CommissionObjections.Add(objection);
        db.AddAuditEntry(clock, new AuditEntry("COMMISSION_OBJECTION_OPENED", nameof(CommissionRecord), recordId.ToString()));
        db.AddOutboxEvent(new CompanyOwnerNoticeDomainEvent(
            Guid.CreateVersion7(), clock.UtcNow, record.DeveloperTenantId,
            $"{record.BrokerageName} objects to commission {record.ReferenceCode}", $"{record.BrokerageName} معترضة على العمولة {record.ReferenceCode}",
            objection.Message, objection.Message, $"/portal/commissions?recordId={recordId}"), tenantId);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException?.Message.Contains("CommissionObjections", StringComparison.Ordinal) == true)
        {
            return AlreadyOpen;
        }

        return ToDto(objection);
    }

    public async Task<Result<CommissionObjectionDto>> AnswerAsync(Guid objectionId, ObjectionTextRequest request, CancellationToken ct = default)
    {
        if (!caller.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only the developer can answer an objection.");
        }

        var objection = await db.CommissionObjections.FirstOrDefaultAsync(o => o.Id == objectionId && o.DeveloperTenantId == tenantId, ct);
        if (objection is null)
        {
            return Error.NotFound("OBJECTION_NOT_FOUND", "Objection not found.");
        }

        if (objection.Reply is not null)
        {
            return Error.Conflict("OBJECTION_ALREADY_ANSWERED", "This objection was already answered.");
        }

        var record = await db.CommissionRecords.AsNoTracking().FirstAsync(r => r.Id == objection.CommissionRecordId, ct);
        objection.Answer(await NameAsync(tenantId, userId, ct), request.Text, clock.UtcNow);
        db.AddAuditEntry(clock, new AuditEntry("COMMISSION_OBJECTION_ANSWERED", nameof(CommissionRecord), record.Id.ToString()));
        db.AddOutboxEvent(new CommissionNotificationOutboxDomainEvent(new CommissionNotificationOutboxPayload(
            Guid.CreateVersion7(), clock.UtcNow, record.DeveloperTenantId, record.BrokerageTenantId, objection.OpenedByUserId, true,
            $"{record.DeveloperName} answered your objection on {record.ReferenceCode}", $"{record.DeveloperName} ردت على اعتراضك على {record.ReferenceCode}",
            objection.Reply!, objection.Reply!, $"/portal/commissions?recordId={record.Id}", record.Id)), tenantId);
        await db.SaveChangesAsync(ct);
        return ToDto(objection);
    }

    /// <summary>The same scope as the commission list, so nobody reads or objects to a commission they cannot see.</summary>
    private async Task<CommissionRecord?> FindRecordAsync(Guid recordId, CancellationToken ct)
    {
        var scoped = await records.BuildScopedQueryAsync(ct);
        return scoped.IsFailure ? null : await scoped.Value.Query.FirstOrDefaultAsync(r => r.Id == recordId, ct);
    }

    private async Task<string> NameAsync(Guid tenantId, Guid userId, CancellationToken ct)
        => (await people.GetActiveCompanyEmployeeAsync(tenantId, userId, ct)).FullName ?? "-";

    private static CommissionObjectionDto ToDto(CommissionObjection o)
        => new(o.Id, o.OpenedByName, o.Message, o.CreatedAtUtc, o.Reply, o.RepliedByName, o.RepliedAtUtc);
}

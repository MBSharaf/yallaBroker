using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Crm.Application;

public sealed record SaveSalesTargetRequest(DateOnly Month, TargetSubject Subject, Guid SubjectId, int Deals, decimal SalesValue);

public sealed record SalesTargetDto(
    Guid Id, DateOnly Month, TargetSubject Subject, Guid SubjectId, string SubjectName, int Deals, decimal SalesValue, int DealsDone, decimal SalesDone);

public sealed class SaveSalesTargetValidator : AbstractValidator<SaveSalesTargetRequest>
{
    public SaveSalesTargetValidator()
    {
        RuleFor(x => x.Subject).IsInEnum();
        RuleFor(x => x.SubjectId).NotEmpty();
        RuleFor(x => x.Month).Must(month => month.Day == 1).WithMessage("Use the first day of the month.");
        RuleFor(x => x.Deals).InclusiveBetween(0, 10_000);
        RuleFor(x => x.SalesValue).InclusiveBetween(0m, 1_000_000_000_000m);
        RuleFor(x => x).Must(x => x.Deals > 0 || x.SalesValue > 0m).WithMessage("Set a number of deals or a sales value.");
    }
}

public interface ISalesTargetService
{
    Task<Result<IReadOnlyList<SalesTargetDto>>> ListAsync(DateOnly month, CancellationToken ct = default);
    Task<Result<IReadOnlyList<SalesTargetDto>>> SaveAsync(SaveSalesTargetRequest request, CancellationToken ct = default);
    Task<Result> RemoveAsync(Guid id, CancellationToken ct = default);
}

public sealed class SalesTargetService(
    CrmDbContext db, ICrmAudienceReader people, ICompanyDirectory companies, BrokerScope scope, ITenantContext caller, IDateTimeProvider clock) : ISalesTargetService
{
    private const int MaxListed = 500;

    public async Task<Result<IReadOnlyList<SalesTargetDto>>> ListAsync(DateOnly month, CancellationToken ct = default)
    {
        if (!caller.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        var query = db.SalesTargets.AsNoTracking().Where(t => t.Month == month);
        if (await scope.ReachableEmployeesAsync(tenantId, userId, ct) is { } employees)
        {
            query = query.Where(t => t.Subject == TargetSubject.Employee && employees.Contains(t.SubjectId));
        }

        var targets = await query.OrderBy(t => t.Subject).ThenBy(t => t.SubjectName).Take(MaxListed).ToListAsync(ct);
        var from = month.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var to = from.AddMonths(1);
        var sold = await db.Deals.AsNoTracking()
            .Where(d => d.Status == DealStatus.Sold && d.ClosedAtUtc >= from && d.ClosedAtUtc < to
                && (companyType == CompanyType.Developer ? d.DeveloperTenantId == tenantId : d.BrokerageTenantId == tenantId))
            .Select(d => new { Employee = companyType == CompanyType.Developer ? d.ResponsibleEmployeeUserId : d.BrokerUserId, d.BrokerageTenantId, d.DealValue })
            .ToListAsync(ct);
        return Result<IReadOnlyList<SalesTargetDto>>.Success(targets.Select(t =>
        {
            var done = sold.Where(d => t.Subject == TargetSubject.Employee ? d.Employee == t.SubjectId : d.BrokerageTenantId == t.SubjectId).ToList();
            return new SalesTargetDto(t.Id, t.Month, t.Subject, t.SubjectId, t.SubjectName, t.Deals, t.SalesValue, done.Count, done.Sum(d => d.DealValue));
        }).ToList());
    }

    public async Task<Result<IReadOnlyList<SalesTargetDto>>> SaveAsync(SaveSalesTargetRequest request, CancellationToken ct = default)
    {
        if (!caller.TryGetCompanyCaller(out var tenantId, out _, out var companyType))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        if (request.Subject == TargetSubject.Brokerage && companyType != CompanyType.Developer)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only a developer sets targets for brokerages.");
        }

        var name = request.Subject == TargetSubject.Employee
            ? (await people.GetActiveCompanyEmployeeAsync(tenantId, request.SubjectId, ct)).FullName
            : await companies.GetNameAsync(request.SubjectId, ct);
        if (name is null)
        {
            return Error.NotFound("TARGET_SUBJECT_NOT_FOUND", "Choose an active employee or a brokerage.");
        }

        var target = await db.SalesTargets.FirstOrDefaultAsync(t => t.Month == request.Month && t.Subject == request.Subject && t.SubjectId == request.SubjectId, ct);
        if (target is null)
        {
            target = SalesTarget.For(tenantId, request.Month, request.Subject, request.SubjectId, name);
            db.SalesTargets.Add(target);
        }

        target.Set(request.Deals, request.SalesValue);
        db.AddAuditEntry(clock, new AuditEntry("SALES_TARGET_SAVED", nameof(SalesTarget), target.Id.ToString(), NewValuesJson: AuditJson.Serialize(new { request.Month, Name = name, request.Deals, request.SalesValue })));
        await db.SaveChangesAsync(ct);
        return await ListAsync(request.Month, ct);
    }

    public async Task<Result> RemoveAsync(Guid id, CancellationToken ct = default)
    {
        var target = await db.SalesTargets.FirstOrDefaultAsync(t => t.Id == id, ct);
        if (target is null)
        {
            return Result.Failure(Error.NotFound("TARGET_NOT_FOUND", "Target not found."));
        }

        db.SalesTargets.Remove(target);
        db.AddAuditEntry(clock, new AuditEntry("SALES_TARGET_REMOVED", nameof(SalesTarget), target.Id.ToString()));
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }
}

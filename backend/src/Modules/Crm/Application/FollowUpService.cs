using Microsoft.EntityFrameworkCore;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Crm.Application;

public sealed record PlanFollowUpRequest(string Title, DateTime DueAtUtc);

public sealed record FollowUpDto(
    Guid Id, Guid LeadId, string LeadReferenceCode, string CustomerFullName, Guid AssignedUserId, string AssignedDisplayName,
    string Title, DateTime DueAtUtc, DateTime? DoneAtUtc);

public interface IFollowUpService
{
    Task<Result<IReadOnlyList<FollowUpDto>>> ListAsync(Guid? leadId, CancellationToken ct = default);
    Task<Result<FollowUpDto>> PlanAsync(Guid leadId, PlanFollowUpRequest request, CancellationToken ct = default);
    Task<Result<FollowUpDto>> CompleteAsync(Guid followUpId, CancellationToken ct = default);
    Task<Result> RemoveAsync(Guid followUpId, CancellationToken ct = default);
}

/// <summary>Reminders that employees set on their clients. Each employee has their own list, and a client shows what the company planned.</summary>
public sealed class FollowUpService(
    CrmDbContext db, LeadService leads, ICrmAudienceReader crmAudience, ITenantContext tenantContext, IDateTimeProvider clock) : IFollowUpService
{
    private const int MaxListed = 100;

    private static readonly Error NotFound = Error.NotFound("FOLLOW_UP_NOT_FOUND", "Reminder not found.");

    public async Task<Result<IReadOnlyList<FollowUpDto>>> ListAsync(Guid? leadId, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out _, out var userId, out _))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        var query = db.FollowUps.AsNoTracking();
        if (leadId is { } id)
        {
            if (await FindReachableLeadAsync(id, ct) is null)
            {
                return Error.NotFound("LEAD_NOT_FOUND", "Lead not found.");
            }

            query = query.Where(f => f.LeadId == id);
        }
        else
        {
            query = query.Where(f => f.AssignedUserId == userId && f.DoneAtUtc == null);
        }

        var items = await query
            .OrderBy(f => f.DoneAtUtc != null).ThenBy(f => f.DueAtUtc)
            .Take(MaxListed)
            .Select(f => ToDto(f))
            .ToListAsync(ct);
        return Result<IReadOnlyList<FollowUpDto>>.Success(items);
    }

    public async Task<Result<FollowUpDto>> PlanAsync(Guid leadId, PlanFollowUpRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out _))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company membership required.");
        }

        if (await FindReachableLeadAsync(leadId, ct) is not { } lead)
        {
            return Error.NotFound("LEAD_NOT_FOUND", "Lead not found.");
        }

        var (_, name) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var followUp = LeadFollowUp.Plan(tenantId, lead, userId, name ?? "-", request.Title, request.DueAtUtc.ToUniversalTime(), clock.UtcNow);
        db.FollowUps.Add(followUp);
        await db.SaveChangesAsync(ct);
        return Result<FollowUpDto>.Success(ToDto(followUp));
    }

    public async Task<Result<FollowUpDto>> CompleteAsync(Guid followUpId, CancellationToken ct = default)
    {
        if (await FindMineAsync(followUpId, ct) is not { } followUp)
        {
            return NotFound;
        }

        followUp.Complete(clock.UtcNow);
        await db.SaveChangesAsync(ct);
        return Result<FollowUpDto>.Success(ToDto(followUp));
    }

    public async Task<Result> RemoveAsync(Guid followUpId, CancellationToken ct = default)
    {
        if (await FindMineAsync(followUpId, ct) is not { } followUp)
        {
            return Result.Failure(NotFound);
        }

        db.FollowUps.Remove(followUp);
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    private async Task<Lead?> FindReachableLeadAsync(Guid leadId, CancellationToken ct)
    {
        var scoped = await leads.BuildScopedLeadsQueryAsync(tenantContext.TenantId!.Value, tenantContext.UserId!.Value, tenantContext.CompanyType, ct);
        return scoped is null ? null : await scoped.FirstOrDefaultAsync(l => l.Id == leadId, ct);
    }

    private Task<LeadFollowUp?> FindMineAsync(Guid followUpId, CancellationToken ct)
        => db.FollowUps.FirstOrDefaultAsync(f => f.Id == followUpId && f.AssignedUserId == tenantContext.UserId, ct);

    private static FollowUpDto ToDto(LeadFollowUp f) => new(
        f.Id, f.LeadId, f.LeadReferenceCode, f.CustomerFullName, f.AssignedUserId, f.AssignedDisplayName, f.Title, f.DueAtUtc, f.DoneAtUtc);
}

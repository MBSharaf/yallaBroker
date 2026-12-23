using Microsoft.EntityFrameworkCore;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Primitives;

namespace Platform.Modules.Teams.Application;

public sealed record CompanyLogItemDto(
    long Id, DateTime TimestampUtc, string Action, string EntityType, string EntityId, string? ActorName, string? Before, string? After, bool Refused);

public interface ICompanyLogService
{
    Task<PagedResult<CompanyLogItemDto>> ListAsync(string? area, Guid? userId, int page, int pageSize, CancellationToken ct = default);
}

/// <summary>Who changed what in the caller's company. The rows are the audit log itself, which nobody can edit.</summary>
public sealed class CompanyLogService(TeamsDbContext db, ITenantContext tenant) : ICompanyLogService
{
    private const int MaxPageSize = 100;

    /// <summary>Reading a sign-in log is for the person it belongs to, on their security page.</summary>
    private const string SignInPrefix = "AUTH_";

    private static readonly Dictionary<string, string[]> Areas = new(StringComparer.OrdinalIgnoreCase)
    {
        ["units"] = ["Unit", "Project", "UnitOffer", "UnitHold", "PriceApproval", "PriceSheetImport"],
        ["clients"] = ["Lead", "Deal", "ClientRules", "SalesTarget"],
        ["money"] = ["CommissionRecord", "CommissionPlan", "CommissionRule", "PaymentTransaction", "TenantSubscription"],
        ["team"] = ["CompanyMembership", "Invitation", "Role", "Team", "User"]
    };

    public async Task<PagedResult<CompanyLogItemDto>> ListAsync(string? area, Guid? userId, int page, int pageSize, CancellationToken ct = default)
    {
        var tenantId = tenant.TenantId!.Value;
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);
        var query = db.AuditLogs.AsNoTracking().Where(a => a.TenantId == tenantId && !a.Action.StartsWith(SignInPrefix));
        if (area is not null && Areas.TryGetValue(area, out var entities))
        {
            query = query.Where(a => entities.Contains(a.EntityType));
        }

        if (userId is { } id)
        {
            query = query.Where(a => a.UserId == id);
        }

        var total = await query.CountAsync(ct);
        var rows = await query.OrderByDescending(a => a.TimestampUtc).ThenByDescending(a => a.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(a => new { a.Id, a.TimestampUtc, a.Action, a.EntityType, a.EntityId, a.UserId, a.PreviousValuesJson, a.NewValuesJson, a.OperationResult })
            .ToListAsync(ct);
        var userIds = rows.Where(r => r.UserId != null).Select(r => r.UserId!.Value).Distinct().ToList();
        var names = await db.CompanyMemberships.AsNoTracking().IgnoreQueryFilters()
            .Where(m => m.TenantId == tenantId && userIds.Contains(m.UserId))
            .Select(m => new { m.UserId, m.FullName })
            .ToListAsync(ct);
        var nameOf = names.GroupBy(n => n.UserId).ToDictionary(g => g.Key, g => g.First().FullName);
        return new PagedResult<CompanyLogItemDto>(
            rows.Select(r => new CompanyLogItemDto(
                r.Id, r.TimestampUtc, r.Action, r.EntityType, r.EntityId,
                r.UserId is { } actor ? nameOf.GetValueOrDefault(actor) : null,
                r.PreviousValuesJson, r.NewValuesJson, r.OperationResult == AuditOperationResult.Denied)).ToList(),
            total, page, pageSize);
    }
}

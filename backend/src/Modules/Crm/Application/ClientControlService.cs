using Microsoft.EntityFrameworkCore;
using Platform.Modules.Crm.Domain;
using Platform.Modules.Crm.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Modules.Crm.Application;

public sealed record ClientRulesDto(int ProtectionDays, int ResponseHours);

/// <param name="LeadIds">Empty moves every client and deal of the employee.</param>
public sealed record MoveClientsRequest(Guid FromUserId, Guid ToUserId, IReadOnlyList<Guid>? LeadIds = null);

public sealed record MoveClientsResult(int Clients, int Deals);

public interface IClientControlService
{
    Task<ClientRulesDto> GetRulesAsync(CancellationToken ct = default);
    Task<Result<ClientRulesDto>> SaveRulesAsync(ClientRulesDto request, CancellationToken ct = default);
    Task<Result<MoveClientsResult>> MoveClientsAsync(MoveClientsRequest request, CancellationToken ct = default);
}

/// <summary>What a company decides about its clients: how long they are protected, and which employee follows them.</summary>
public sealed class ClientControlService(
    CrmDbContext db,
    ClientProtectionService protection,
    ICrmAudienceReader crmAudience,
    BrokerScope scope,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IClientControlService
{
    private const int MaxClientsPerMove = 2000;

    public async Task<ClientRulesDto> GetRulesAsync(CancellationToken ct = default)
    {
        var (protectionDays, responseHours) = await protection.GetRulesAsync(tenantContext.TenantId!.Value, ct);
        return new ClientRulesDto(protectionDays, responseHours);
    }

    public async Task<Result<ClientRulesDto>> SaveRulesAsync(ClientRulesDto request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var rules = await db.ClientRules.FirstOrDefaultAsync(r => r.TenantId == tenantId, ct);
        if (rules is null)
        {
            rules = ClientRules.For(tenantId);
            db.ClientRules.Add(rules);
        }

        var before = AuditJson.Serialize(new { rules.ProtectionDays, rules.ResponseHours });
        rules.Change(request.ProtectionDays, request.ResponseHours, clock.UtcNow);
        db.AddAuditEntry(clock, new AuditEntry("CLIENT_RULES_CHANGED", nameof(ClientRules), tenantId.ToString(), before, AuditJson.Serialize(request)));
        await db.SaveChangesAsync(ct);
        return Result<ClientRulesDto>.Success(request);
    }

    public async Task<Result<MoveClientsResult>> MoveClientsAsync(MoveClientsRequest request, CancellationToken ct = default)
    {
        if (!tenantContext.TryGetCompanyCaller(out var tenantId, out var userId, out var companyType) || companyType != CompanyType.Brokerage)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only a brokerage can move clients between its employees.");
        }

        var (exists, toName) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, request.ToUserId, ct);
        if (!exists || toName is null)
        {
            return Error.NotFound("EMPLOYEE_NOT_FOUND", "Choose an active employee of your company.");
        }

        if (!await scope.CanReachAsync(tenantId, userId, request.FromUserId, ct) || !await scope.CanReachAsync(tenantId, userId, request.ToUserId, ct))
        {
            return Error.Forbidden("DATA_SCOPE_FORBIDDEN", "You can move clients only between employees of your team.");
        }

        var chosen = request.LeadIds ?? [];
        var leads = await db.Leads
            .Where(l => l.BrokerageTenantId == tenantId && l.BrokerUserId == request.FromUserId && (chosen.Count == 0 || chosen.Contains(l.Id)))
            .OrderBy(l => l.Id).Take(MaxClientsPerMove).ToListAsync(ct);
        var leadIds = leads.Select(l => (Guid?)l.Id).ToList();
        var deals = await db.Deals
            .Where(d => d.BrokerageTenantId == tenantId && d.BrokerUserId == request.FromUserId && (chosen.Count == 0 || leadIds.Contains(d.LeadId)))
            .OrderBy(d => d.Id).Take(MaxClientsPerMove).ToListAsync(ct);
        if (leads.Count == 0 && deals.Count == 0)
        {
            return Error.NotFound("NO_CLIENTS_TO_MOVE", "This employee has no clients to move.");
        }

        var now = clock.UtcNow;
        var (_, actor) = await crmAudience.GetActiveCompanyEmployeeAsync(tenantId, userId, ct);
        var actorName = actor ?? "Manager";
        foreach (var lead in leads)
        {
            var fromName = lead.BrokerDisplayName;
            lead.MoveToBroker(request.ToUserId, toName, now);
            db.LeadHistory.Add(LeadHistory.Create(
                lead.Id, lead.DeveloperTenantId, lead.BrokerageTenantId, userId, actorName, CompanyType.Brokerage,
                "LEAD_MOVED", lead.Status, lead.Status, $"Moved from {fromName} to {toName}.", now));
        }

        foreach (var deal in deals)
        {
            deal.MoveToBroker(request.ToUserId, toName, now);
        }

        foreach (var followUp in await db.FollowUps.Where(f => f.AssignedUserId == request.FromUserId && f.DoneAtUtc == null && leadIds.Contains(f.LeadId)).ToListAsync(ct))
        {
            followUp.MoveTo(request.ToUserId, toName);
        }

        db.AddAuditEntry(clock, new AuditEntry(
            "CLIENTS_MOVED", nameof(Lead), request.ToUserId.ToString(),
            NewValuesJson: AuditJson.Serialize(new { request.FromUserId, request.ToUserId, Clients = leads.Count, Deals = deals.Count })));
        db.AddOutboxEvent(new CrmNotificationOutboxDomainEvent(new CrmNotificationOutboxPayload(
            Guid.CreateVersion7(), now, CrmNotificationKind.NewActivity, Guid.Empty, tenantId,
            TargetUserId: request.ToUserId, TargetTenantId: tenantId, NotifyDeveloperLeadTeam: false, IsHighPriority: true,
            TitleEn: $"{leads.Count} clients moved to you",
            TitleAr: $"اتنقل ليك {ArabicCount.Clients(leads.Count)}",
            BodyEn: $"{actorName} moved clients to you. Follow them up from the Clients page.",
            BodyAr: $"{actorName} نقل ليك عملاء. تابعهم من صفحة العملاء.",
            DeepLink: "/portal/pipeline", EntityType: nameof(Lead), EntityId: request.ToUserId)), tenantId);
        await db.SaveChangesAsync(ct);
        return Result<MoveClientsResult>.Success(new MoveClientsResult(leads.Count, deals.Count));
    }
}

/// <summary>Which employees' clients the caller may touch: their own, their team's, or the whole company's.</summary>
public sealed class BrokerScope(IPermissionEvaluator permissions, IBrokerageTeamScopeReader teams, ITenantContext tenantContext)
{
    public async Task<bool> CanReachAsync(Guid tenantId, Guid callerUserId, Guid ownerUserId, CancellationToken ct)
        => await ReachableEmployeesAsync(tenantId, callerUserId, ct) is not { } employees || employees.Contains(ownerUserId);

    /// <returns>Null when the caller sees the whole company.</returns>
    public async Task<IReadOnlyCollection<Guid>?> ReachableEmployeesAsync(Guid tenantId, Guid callerUserId, CancellationToken ct)
    {
        var effective = await permissions.GetEffectivePermissionsAsync(callerUserId, tenantId, tenantContext.ActorType, tenantContext.CompanyType, ct);
        if (effective?.DataScope == DataScope.Company)
        {
            return null;
        }

        var employees = effective?.DataScope == DataScope.Team
            ? (await teams.GetScopedMembersAsync(tenantId, callerUserId, DataScope.Team, effective.TeamId, ct)).Select(m => m.UserId).ToHashSet()
            : [];
        employees.Add(callerUserId);
        return employees;
    }
}

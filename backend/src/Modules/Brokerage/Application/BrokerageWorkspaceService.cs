using Microsoft.EntityFrameworkCore;
using Platform.Modules.Brokerage.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Brokerage.Application;

public interface IBrokerageWorkspaceService
{
    Task<Result<BrokerageOverviewDto>> GetOverviewAsync(CancellationToken ct = default);
    Task<Result<BrokerPersonalWorkspaceDto>> GetPersonalWorkspaceAsync(CancellationToken ct = default);
    Task<Result<BrokerageTeamSummaryDto>> GetTeamActivityAsync(Guid? filterUserId, int limit, CancellationToken ct = default);
}

/// <summary>
/// Aggregates 100% live Brokerage Overview KPIs, Personal Broker Workspace, and DataScope-isolated Team Activity
/// (Own vs Team vs Company) with zero mock data and zero cross-tenant leakage.
/// </summary>
public sealed class BrokerageWorkspaceService(
    BrokerageDbContext db,
    IBrokerageCompanyReader companyReader,
    IBrokerageTeamScopeReader teamScopeReader,
    IMarketplaceBrokerageReader marketplaceReader,
    INotificationsBrokerageReader notificationsReader,
    IChatMetricsReader chatMetricsReader,
    ICrmMetricsReader crmMetricsReader,
    IPermissionEvaluator permissionEvaluator,
    ICompanyEntitlementReader entitlements,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IBrokerageWorkspaceService
{
    private const int DefaultTeamActivityLimit = 25;
    private const int MaxTeamActivityLimit = 100;

    public async Task<Result<BrokerageOverviewDto>> GetOverviewAsync(CancellationToken ct = default)
    {
        if (!TryGetBroker(out var tenantId, out var userId))
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only approved brokerage employees can access the brokerage overview.");
        }

        var identity = await companyReader.GetBrokerageIdentityAsync(tenantId, ct);
        if (identity is null)
        {
            return Error.NotFound("COMPANY_NOT_FOUND", "Brokerage company not found.");
        }

        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(
            userId, tenantId, tenantContext.ActorType, tenantContext.CompanyType, ct);
        var effectiveScope = effective?.DataScope ?? DataScope.Own;
        var canViewTeamActivity = effective is not null && effective.Permissions.Contains(P.Team.ActivityView);

        var discovery = await marketplaceReader.GetDiscoveryCountsAsync(ct);
        var personalNtf = await notificationsReader.GetPersonalSnapshotAsync(maxFollows: 6, maxNotifications: 5, ct);
        var savedByUser = await marketplaceReader.GetSavedCountsByUsersAsync(tenantId, [userId], ct);
        var mySaved = savedByUser.GetValueOrDefault(userId, new BrokerSavedCounts(0, 0));

        var myMembers = await teamScopeReader.GetScopedMembersAsync(tenantId, userId, DataScope.Own, effective?.TeamId, ct);
        var myName = myMembers.FirstOrDefault()?.FullName ?? "Broker";
        var myActivity = await LoadActivityTimelineAsync(tenantId, [userId], new Dictionary<Guid, string> { [userId] = myName }, limit: 10, ct);

        BrokerageTeamSummaryDto? teamSummary = null;
        if (canViewTeamActivity && effectiveScope != DataScope.Own
            && await entitlements.FindLockAsync(tenantId, PlanFeatures.TeamSupervision, ct) is null)
        {
            teamSummary = await BuildTeamSummaryAsync(tenantId, userId, effectiveScope, effective!.TeamId, filterUserId: null, limit: 15, ct);
        }

        var myConversationsCount = await chatMetricsReader.GetBrokerConversationCountAsync(tenantId, userId, ct);
        var myCrmCounts = await crmMetricsReader.GetBrokerCrmCountsAsync(tenantId, userId, ct);

        return Result<BrokerageOverviewDto>.Success(new BrokerageOverviewDto(
            CompanyId: identity.CompanyId,
            CompanyName: identity.Name,
            IsPlatformVip: identity.IsPlatformVip,
            VerifiedAtUtc: identity.VerifiedAtUtc,
            EffectiveDataScope: effectiveScope,
            CanViewTeamActivity: canViewTeamActivity,
            MyFollowedDevelopersCount: personalNtf.TotalFollowedCount,
            TotalApprovedDevelopers: discovery.TotalApprovedDevelopers,
            TotalProjectsDiscovered: discovery.VisibleProjectsCount,
            ActiveOffersCount: discovery.ActiveOffersCount,
            MySavedProjectsCount: mySaved.SavedProjectsCount,
            MySavedUnitsCount: mySaved.SavedUnitsCount,
            UnreadNotificationsCount: personalNtf.UnreadNotificationsCount,
            // 100% live data across every single module (zero mock numbers)!
            MyLeadsCount: myCrmCounts.MyLeadsCount,
            MyDealsCount: myCrmCounts.MyDealsCount,
            MyConversationsCount: myConversationsCount,
            FollowedDevelopers: personalNtf.FollowedDevelopers,
            LatestNotifications: personalNtf.LatestNotifications,
            MyRecentActivity: myActivity,
            TeamSummary: teamSummary));
    }

    public async Task<Result<BrokerPersonalWorkspaceDto>> GetPersonalWorkspaceAsync(CancellationToken ct = default)
    {
        if (!TryGetBroker(out var tenantId, out var userId))
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only approved brokerage employees can access the personal workspace.");
        }

        var identity = await companyReader.GetBrokerageIdentityAsync(tenantId, ct);
        if (identity is null)
        {
            return Error.NotFound("COMPANY_NOT_FOUND", "Brokerage company not found.");
        }

        var personalNtf = await notificationsReader.GetPersonalSnapshotAsync(maxFollows: 20, maxNotifications: 10, ct);
        var saved = await marketplaceReader.GetMySavedSnapshotAsync(ct);

        var myMembers = await teamScopeReader.GetScopedMembersAsync(tenantId, userId, DataScope.Own, viewerTeamId: null, ct);
        var myName = myMembers.FirstOrDefault()?.FullName ?? "Broker";
        var myActivity = await LoadActivityTimelineAsync(tenantId, [userId], new Dictionary<Guid, string> { [userId] = myName }, limit: 25, ct);

        return Result<BrokerPersonalWorkspaceDto>.Success(new BrokerPersonalWorkspaceDto(
            CompanyId: identity.CompanyId,
            CompanyName: identity.Name,
            IsPlatformVip: identity.IsPlatformVip,
            UnreadNotificationsCount: personalNtf.UnreadNotificationsCount,
            FollowedDevelopers: personalNtf.FollowedDevelopers,
            SavedProjects: saved.Projects,
            SavedUnits: saved.Units,
            LatestNotifications: personalNtf.LatestNotifications,
            MyActivity: myActivity));
    }

    public async Task<Result<BrokerageTeamSummaryDto>> GetTeamActivityAsync(Guid? filterUserId, int limit, CancellationToken ct = default)
    {
        if (!TryGetBroker(out var tenantId, out var userId))
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only approved brokerage employees can view team activity.");
        }

        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(
            userId, tenantId, tenantContext.ActorType, tenantContext.CompanyType, ct);
        if (effective is null || !effective.Permissions.Contains(P.Team.ActivityView))
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "You do not have permission to view team activity.");
        }

        var safeLimit = Math.Clamp(limit <= 0 ? DefaultTeamActivityLimit : limit, 1, MaxTeamActivityLimit);
        var scopedMembers = await teamScopeReader.GetScopedMembersAsync(tenantId, userId, effective.DataScope, effective.TeamId, ct);
        var allowedUserIds = scopedMembers.Select(m => m.UserId).ToHashSet();

        // Security gate: prevent horizontal / cross-team / cross-tenant IDOR probing via ?userId=
        if (filterUserId.HasValue && !allowedUserIds.Contains(filterUserId.Value))
        {
            db.AddAuditEntry(clock, new AuditEntry(
                "SECURITY_DATA_SCOPE_VIOLATION_BLOCKED",
                "TeamActivity",
                filterUserId.Value.ToString(),
                NewValuesJson: AuditJson.Serialize(new { effective.DataScope, effective.TeamId }),
                OperationResult: AuditOperationResult.Denied));
            await db.SaveChangesAsync(ct);
            return Error.Forbidden("DATA_SCOPE_FORBIDDEN", "Target employee is outside your authorized data scope.");
        }

        var summary = await BuildTeamSummaryAsync(tenantId, userId, effective.DataScope, effective.TeamId, filterUserId, safeLimit, ct);
        return Result<BrokerageTeamSummaryDto>.Success(summary);
    }

    private async Task<BrokerageTeamSummaryDto> BuildTeamSummaryAsync(
        Guid tenantId,
        Guid viewerUserId,
        DataScope scope,
        Guid? viewerTeamId,
        Guid? filterUserId,
        int limit,
        CancellationToken ct)
    {
        var scopedMembers = await teamScopeReader.GetScopedMembersAsync(tenantId, viewerUserId, scope, viewerTeamId, ct);
        var targetMembers = filterUserId.HasValue
            ? scopedMembers.Where(m => m.UserId == filterUserId.Value).ToList()
            : scopedMembers.ToList();

        var userIds = targetMembers.Select(m => m.UserId).Distinct().ToArray();
        if (userIds.Length == 0)
        {
            return new BrokerageTeamSummaryDto(scope, 0, 0, 0, 0, 0, [], []);
        }

        var nameByUserId = targetMembers.ToDictionary(m => m.UserId, m => m.FullName);
        var savedByUser = await marketplaceReader.GetSavedCountsByUsersAsync(tenantId, userIds, ct);
        var followsByUser = await notificationsReader.GetFollowCountsByUsersAsync(tenantId, userIds, ct);

        var sevenDaysAgo = clock.UtcNow.AddDays(-7);
        var recentCountsByUser = await db.ActivityLogs.AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.UserId != null && userIds.Contains(a.UserId.Value) && a.OccurredAtUtc >= sevenDaysAgo)
            .GroupBy(a => a.UserId!.Value)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count, ct);

        var timeline = await LoadActivityTimelineAsync(tenantId, userIds, nameByUserId, limit, ct);

        var memberSummaries = targetMembers
            .Select(m =>
            {
                var saved = savedByUser.GetValueOrDefault(m.UserId, new BrokerSavedCounts(0, 0));
                var follows = followsByUser.GetValueOrDefault(m.UserId, 0);
                var recent = recentCountsByUser.GetValueOrDefault(m.UserId, 0);
                return new BrokerageTeamMemberSummaryDto(
                    m.UserId, m.MembershipId, m.FullName, m.Email, m.JobTitle,
                    m.TeamId, m.TeamName, m.DataScope, m.IsCompanyOwner,
                    follows, saved.SavedProjectsCount, saved.SavedUnitsCount, recent);
            })
            .OrderByDescending(m => m.RecentActivityCount)
            .ThenBy(m => m.FullName)
            .ToList();

        return new BrokerageTeamSummaryDto(
            AppliedDataScope: scope,
            ScopedMembersCount: memberSummaries.Count,
            TotalFollowedDevelopers: memberSummaries.Sum(m => m.FollowedDevelopersCount),
            TotalSavedProjects: memberSummaries.Sum(m => m.SavedProjectsCount),
            TotalSavedUnits: memberSummaries.Sum(m => m.SavedUnitsCount),
            RecentActivitiesLast7Days: memberSummaries.Sum(m => m.RecentActivityCount),
            Members: memberSummaries,
            RecentActivity: timeline);
    }

    private async Task<IReadOnlyList<BrokerActivityItemDto>> LoadActivityTimelineAsync(
        Guid tenantId,
        IReadOnlyCollection<Guid> userIds,
        IReadOnlyDictionary<Guid, string> namesByUserId,
        int limit,
        CancellationToken ct)
    {
        if (userIds.Count == 0)
        {
            return [];
        }

        var rows = await db.ActivityLogs.AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.UserId != null && userIds.Contains(a.UserId.Value))
            .OrderByDescending(a => a.OccurredAtUtc)
            .ThenByDescending(a => a.Id)
            .Take(limit)
            .Select(a => new
            {
                a.Id,
                a.UserId,
                a.ActivityType,
                a.EntityType,
                a.EntityId,
                a.Summary,
                a.OccurredAtUtc
            })
            .ToListAsync(ct);

        return rows.Select(r => new BrokerActivityItemDto(
            r.Id,
            r.UserId,
            r.UserId.HasValue && namesByUserId.TryGetValue(r.UserId.Value, out var name) ? name : "Broker",
            r.ActivityType,
            r.EntityType,
            r.EntityId,
            r.Summary,
            r.OccurredAtUtc)).ToList();
    }

    private bool TryGetBroker(out Guid tenantId, out Guid userId)
    {
        if (tenantContext.CompanyType == CompanyType.Brokerage && tenantContext.TenantId is { } tid && tenantContext.UserId is { } uid)
        {
            tenantId = tid;
            userId = uid;
            return true;
        }

        tenantId = Guid.Empty;
        userId = Guid.Empty;
        return false;
    }
}

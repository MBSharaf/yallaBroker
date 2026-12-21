using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Knowledge.Domain;
using Platform.Modules.Knowledge.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Modules.Knowledge.Application;

public interface IEnterpriseReportsService
{
    Task<Result<DeveloperEnterpriseReportDto>> GetDeveloperReportAsync(ReportDateRangeFilter range, CancellationToken ct = default);
    Task<Result<BrokerageEnterpriseReportDto>> GetBrokerageReportAsync(ReportDateRangeFilter range, CancellationToken ct = default);
    Task<Result<(string FileName, string CsvContent)>> ExportCsvReportAsync(ReportDateRangeFilter range, CancellationToken ct = default);
}

/// <summary>
/// Live Enterprise Reports &amp; Safe CSV Export Service (FR-28 — 0% Mock Data).
/// Strictly honors Own / Team / Company DataScope, neutralizes CSV Formula Injection,
/// and records mandatory AuditLog entries on every export.
/// </summary>
public sealed class EnterpriseReportsService(
    KnowledgeDbContext db,
    ICatalogReportReader catalogReports,
    ICrmReportReader crmReports,
    ICommissionReportReader commissionReports,
    IChatReportReader chatReports,
    IVipPartnerMembershipReader vipReader,
    ICompanyDirectory companies,
    IBrokerageTeamScopeReader teamScopeReader,
    IPermissionEvaluator permissionEvaluator,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IEnterpriseReportsService
{
    private const int DefaultDays = 30;
    private const int MaxRangeDays = 366;

    public async Task<Result<DeveloperEnterpriseReportDto>> GetDeveloperReportAsync(
        ReportDateRangeFilter range,
        CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Developer || !tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
        {
            return Error.Forbidden("DEVELOPER_ONLY", "Only approved developer companies can view developer enterprise reports.");
        }

        var (fromUtc, toUtc) = NormalizeRange(range, clock.UtcNow);
        var devId = tenantContext.TenantId.Value;
        var (dataScope, scopedUserIds) = await ResolveUserScopeAsync(devId, ct);

        var companyName = await companies.GetNameAsync(devId, ct) ?? "Developer";
        var inventory = await catalogReports.GetDeveloperInventoryReportAsync(devId, fromUtc, toUtc, ct);
        var crm = await crmReports.GetDeveloperCrmReportAsync(devId, fromUtc, toUtc, scopedUserIds, ct);
        var commissions = await commissionReports.GetDeveloperCommissionReportAsync(devId, fromUtc, toUtc, ct);
        var chat = await chatReports.GetDeveloperChatReportAsync(devId, fromUtc, toUtc, ct);
        var whatsApp = await BuildWhatsAppEffectivenessAsync(devId, fromUtc, toUtc, crm.ProjectBreakdown, ct);
        var knowledge = await BuildDeveloperKnowledgeMetricsAsync(devId, ct);

        return Result<DeveloperEnterpriseReportDto>.Success(new DeveloperEnterpriseReportDto(
            devId,
            companyName,
            fromUtc,
            toUtc,
            dataScope,
            clock.UtcNow,
            inventory,
            crm,
            commissions,
            chat,
            whatsApp,
            knowledge));
    }

    public async Task<Result<BrokerageEnterpriseReportDto>> GetBrokerageReportAsync(
        ReportDateRangeFilter range,
        CancellationToken ct = default)
    {
        if (tenantContext.CompanyType != CompanyType.Brokerage || !tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
        {
            return Error.Forbidden("BROKERAGE_ONLY", "Only approved brokerage companies can view brokerage enterprise reports.");
        }

        var (fromUtc, toUtc) = NormalizeRange(range, clock.UtcNow);
        var brokId = tenantContext.TenantId.Value;
        var (dataScope, scopedUserIds) = await ResolveUserScopeAsync(brokId, ct);

        var companyName = await companies.GetNameAsync(brokId, ct) ?? "Brokerage";
        var crm = await crmReports.GetBrokerageCrmReportAsync(brokId, fromUtc, toUtc, scopedUserIds, ct);
        var commissions = await commissionReports.GetBrokerageDisclosedCommissionReportAsync(brokId, fromUtc, toUtc, scopedUserIds, ct);
        var chat = await chatReports.GetBrokerageChatReportAsync(brokId, fromUtc, toUtc, scopedUserIds, ct);

        var privateVipDevs = (await vipReader.GetDevelopersGrantingPrivateVipAsync(brokId, ct)).ToArray();
        var isPlatformVip = tenantContext.IsPlatformVip;

        var accessibleDocsCount = await db.KnowledgeDocuments.AsNoTracking().IgnoreQueryFilters()
            .CountAsync(d => !d.IsDeleted
                && d.Status == KnowledgeDocumentStatus.Active
                && (d.VisibilityMode == KnowledgeVisibilityMode.PublicApprovedBrokerages
                    || (d.VisibilityMode == KnowledgeVisibilityMode.MyVipPartnersOnly && privateVipDevs.Contains(d.TenantId))
                    || (d.VisibilityMode == KnowledgeVisibilityMode.PlatformVipOnly && isPlatformVip)), ct);

        return Result<BrokerageEnterpriseReportDto>.Success(new BrokerageEnterpriseReportDto(
            brokId,
            companyName,
            fromUtc,
            toUtc,
            dataScope,
            isPlatformVip,
            clock.UtcNow,
            crm,
            commissions,
            chat,
            accessibleDocsCount));
    }

    public async Task<Result<(string FileName, string CsvContent)>> ExportCsvReportAsync(
        ReportDateRangeFilter range,
        CancellationToken ct = default)
    {
        if (!tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
        {
            return Error.Forbidden("ACCESS_FORBIDDEN", "Company authentication is required to export reports.");
        }

        if (tenantContext.CompanyType == CompanyType.Developer)
        {
            var reportRes = await GetDeveloperReportAsync(range, ct);
            if (reportRes.IsFailure) return reportRes.Error;

            var r = reportRes.Value!;
            var csv = BuildDeveloperCsv(r);
            await RecordExportAuditAsync("DEVELOPER_ENTERPRISE_REPORT", r.FromUtc, r.ToUtc, r.AppliedDataScope, ct);
            return ($"developer-report-{clock.UtcNow:yyyyMMdd}.csv", csv);
        }

        if (tenantContext.CompanyType == CompanyType.Brokerage)
        {
            var reportRes = await GetBrokerageReportAsync(range, ct);
            if (reportRes.IsFailure) return reportRes.Error;

            var r = reportRes.Value!;
            var csv = BuildBrokerageCsv(r);
            await RecordExportAuditAsync("BROKERAGE_ENTERPRISE_REPORT", r.FromUtc, r.ToUtc, r.AppliedDataScope, ct);
            return ($"brokerage-report-{clock.UtcNow:yyyyMMdd}.csv", csv);
        }

        return Error.Forbidden("COMPANY_ONLY", "Enterprise report export is available for Developer and Brokerage workspaces.");
    }

    private async Task RecordExportAuditAsync(
        string reportType,
        DateTime fromUtc,
        DateTime toUtc,
        DataScope scope,
        CancellationToken ct)
    {
        db.AddAuditEntry(clock, new AuditEntry(
            "REPORT_EXPORTED",
            reportType,
            tenantContext.TenantId!.Value.ToString(),
            NewValuesJson: AuditJson.Serialize(new { fromUtc, toUtc, DataScope = scope.ToString() })));
        await db.SaveChangesAsync(ct);
    }

    private async Task<(DataScope Scope, IReadOnlyCollection<Guid>? ScopedUserIds)> ResolveUserScopeAsync(
        Guid tenantId,
        CancellationToken ct)
    {
        var userId = tenantContext.UserId!.Value;
        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(
            userId, tenantId, tenantContext.ActorType, tenantContext.CompanyType, ct);

        if (effective is null)
        {
            return (DataScope.Own, [userId]);
        }

        if (effective.IsCompanyOwner || effective.DataScope == DataScope.Company)
        {
            return (DataScope.Company, null);
        }

        if (effective.DataScope == DataScope.Team)
        {
            var members = await teamScopeReader.GetScopedMembersAsync(tenantId, userId, DataScope.Team, effective.TeamId, ct);
            var ids = members.Select(m => m.UserId).Append(userId).Distinct().ToArray();
            return (DataScope.Team, ids);
        }

        return (DataScope.Own, [userId]);
    }

    private async Task<WhatsAppEffectivenessReportDto> BuildWhatsAppEffectivenessAsync(
        Guid developerTenantId,
        DateTime fromUtc,
        DateTime toUtc,
        IReadOnlyList<ProjectCrmBreakdownRow> projectCrm,
        CancellationToken ct)
    {
        var events = await db.WhatsAppLinkEvents.AsNoTracking()
            .Where(e => e.TenantId == developerTenantId
                && e.OccurredAtUtc >= fromUtc
                && e.OccurredAtUtc <= toUtc)
            .Select(e => new { e.ProjectId, e.ProjectName, e.EventKind })
            .ToListAsync(ct);

        var leadsByProject = projectCrm.ToDictionary(p => p.ProjectId, p => p);
        var allProjectIds = events.Select(e => e.ProjectId)
            .Concat(projectCrm.Select(p => p.ProjectId))
            .Distinct()
            .ToList();

        var byProject = allProjectIds.Select(pid =>
        {
            var pEvents = events.Where(e => e.ProjectId == pid).ToList();
            var broadcasts = pEvents.Count(e => e.EventKind == WhatsAppLinkEventKind.BroadcastGenerated);
            var clicks = pEvents.Count(e => e.EventKind == WhatsAppLinkEventKind.TeaserLinkOpened);
            var leads = leadsByProject.TryGetValue(pid, out var crmRow) ? crmRow.LeadsCount : 0;
            var name = pEvents.FirstOrDefault()?.ProjectName ?? crmRow?.ProjectName ?? "Project";
            var rate = clicks > 0 ? decimal.Round((decimal)leads * 100m / clicks, 1) : 0m;

            return new WhatsAppEffectivenessProjectRow(pid, name, broadcasts, clicks, leads, Math.Min(100m, rate));
        })
        .Where(r => r.BroadcastsGenerated > 0 || r.TeaserClicks > 0 || r.LeadsGenerated > 0)
        .OrderByDescending(r => r.TeaserClicks)
        .ThenByDescending(r => r.BroadcastsGenerated)
        .Take(30)
        .ToList();

        var totalBroadcasts = events.Count(e => e.EventKind == WhatsAppLinkEventKind.BroadcastGenerated);
        var totalClicks = events.Count(e => e.EventKind == WhatsAppLinkEventKind.TeaserLinkOpened);
        var totalLeads = projectCrm.Sum(p => p.LeadsCount);
        var overallRate = totalClicks > 0 ? decimal.Round((decimal)totalLeads * 100m / totalClicks, 1) : 0m;

        return new WhatsAppEffectivenessReportDto(
            totalBroadcasts,
            totalClicks,
            totalLeads,
            Math.Min(100m, overallRate),
            byProject);
    }

    private async Task<KnowledgeSummaryMetricsDto> BuildDeveloperKnowledgeMetricsAsync(
        Guid developerTenantId,
        CancellationToken ct)
    {
        var docs = await db.KnowledgeDocuments.AsNoTracking()
            .Where(d => d.TenantId == developerTenantId)
            .Select(d => new { d.Status, d.IsAiSourceEnabled, d.VisibilityMode })
            .ToListAsync(ct);

        return new KnowledgeSummaryMetricsDto(
            TotalDocuments: docs.Count,
            ActiveDocuments: docs.Count(d => d.Status == KnowledgeDocumentStatus.Active),
            AiEnabledDocuments: docs.Count(d => d.Status == KnowledgeDocumentStatus.Active && d.IsAiSourceEnabled),
            PublicDocuments: docs.Count(d => d.VisibilityMode == KnowledgeVisibilityMode.PublicApprovedBrokerages),
            VipRestrictedDocuments: docs.Count(d => d.VisibilityMode is KnowledgeVisibilityMode.MyVipPartnersOnly or KnowledgeVisibilityMode.PlatformVipOnly),
            InternalOnlyDocuments: docs.Count(d => d.VisibilityMode == KnowledgeVisibilityMode.InternalOnly));
    }

    private static (DateTime FromUtc, DateTime ToUtc) NormalizeRange(ReportDateRangeFilter range, DateTime nowUtc)
    {
        var toUtc = range.ToUtc ?? nowUtc;
        var fromUtc = range.FromUtc ?? toUtc.AddDays(-DefaultDays);
        if (fromUtc > toUtc)
        {
            fromUtc = toUtc.AddDays(-DefaultDays);
        }

        if ((toUtc - fromUtc).TotalDays > MaxRangeDays)
        {
            fromUtc = toUtc.AddDays(-MaxRangeDays);
        }

        return (fromUtc, toUtc);
    }

    private static string BuildDeveloperCsv(DeveloperEnterpriseReportDto r)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Section,Metric,Value,Detail");
        sb.AppendLine($"Summary,Company,{CsvSafe(r.CompanyName)},DataScope={r.AppliedDataScope}");
        sb.AppendLine($"Summary,Period,{r.FromUtc:yyyy-MM-dd}..{r.ToUtc:yyyy-MM-dd},GeneratedAt={r.GeneratedAtUtc:O}");
        sb.AppendLine($"Inventory,TotalProjects,{r.Inventory.TotalProjects},Published={r.Inventory.PublishedProjects}");
        sb.AppendLine($"Inventory,TotalUnits,{r.Inventory.TotalUnits},Available={r.Inventory.AvailableUnits};Reserved={r.Inventory.ReservedUnits};Sold={r.Inventory.SoldUnits}");
        sb.AppendLine($"CRM,LeadsInPeriod,{r.Crm.TotalLeadsInPeriod},LeadToDealConversion={r.Crm.LeadToDealConversionPercent.ToString(CultureInfo.InvariantCulture)}%");
        sb.AppendLine($"CRM,DealsInPeriod,{r.Crm.TotalDealsInPeriod},Sold={r.Crm.SoldDeals};WinRate={r.Crm.DealWinRatePercent.ToString(CultureInfo.InvariantCulture)}%");
        sb.AppendLine($"CRM,ClosedSoldValue,{r.Crm.ClosedSoldValue.ToString("F2", CultureInfo.InvariantCulture)},{CsvSafe(r.Crm.CurrencyCode)}");
        sb.AppendLine($"Commissions,TotalAccrued,{r.Commissions.TotalAccruedAmount.ToString("F2", CultureInfo.InvariantCulture)},Paid={r.Commissions.TotalPaidAmount.ToString("F2", CultureInfo.InvariantCulture)};Remaining={r.Commissions.TotalRemainingAmount.ToString("F2", CultureInfo.InvariantCulture)}");
        sb.AppendLine($"Chat,Conversations,{r.Chat.ConversationsInPeriod},TakeoverRate={r.Chat.HumanTakeoverRatePercent.ToString(CultureInfo.InvariantCulture)}%;AiMessages={r.Chat.AiMessagesInPeriod};HumanMessages={r.Chat.HumanDeveloperMessagesInPeriod}");
        sb.AppendLine($"WhatsApp,BroadcastsGenerated,{r.WhatsAppEffectiveness.TotalBroadcastsGenerated},TeaserClicks={r.WhatsAppEffectiveness.TotalTeaserClicks};ClickToLead={r.WhatsAppEffectiveness.OverallClickToLeadRatePercent.ToString(CultureInfo.InvariantCulture)}%");
        sb.AppendLine($"Knowledge,ActiveDocuments,{r.Knowledge.ActiveDocuments},AiEnabled={r.Knowledge.AiEnabledDocuments};VipRestricted={r.Knowledge.VipRestrictedDocuments};InternalOnly={r.Knowledge.InternalOnlyDocuments}");

        foreach (var emp in r.Crm.EmployeePerformance)
        {
            sb.AppendLine($"EmployeePerformance,{CsvSafe(emp.DisplayName)},{emp.ClosedDealValue.ToString("F2", CultureInfo.InvariantCulture)},Leads={emp.AssignedLeads};Sold={emp.SoldDeals};Conv={emp.ConversionRatePercent.ToString(CultureInfo.InvariantCulture)}%");
        }

        foreach (var wa in r.WhatsAppEffectiveness.ByProject)
        {
            sb.AppendLine($"WhatsAppByProject,{CsvSafe(wa.ProjectName)},{wa.TeaserClicks},Broadcasts={wa.BroadcastsGenerated};Leads={wa.LeadsGenerated};Rate={wa.ClickToLeadRatePercent.ToString(CultureInfo.InvariantCulture)}%");
        }

        return sb.ToString();
    }

    private static string BuildBrokerageCsv(BrokerageEnterpriseReportDto r)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Section,Metric,Value,Detail");
        sb.AppendLine($"Summary,Company,{CsvSafe(r.CompanyName)},DataScope={r.AppliedDataScope};PlatformVip={r.IsPlatformVip}");
        sb.AppendLine($"Summary,Period,{r.FromUtc:yyyy-MM-dd}..{r.ToUtc:yyyy-MM-dd},GeneratedAt={r.GeneratedAtUtc:O}");
        sb.AppendLine($"CRM,LeadsInPeriod,{r.Crm.TotalLeadsInPeriod},LeadToDealConversion={r.Crm.LeadToDealConversionPercent.ToString(CultureInfo.InvariantCulture)}%");
        sb.AppendLine($"CRM,DealsInPeriod,{r.Crm.TotalDealsInPeriod},Sold={r.Crm.SoldDeals};WinRate={r.Crm.DealWinRatePercent.ToString(CultureInfo.InvariantCulture)}%");
        sb.AppendLine($"CRM,ClosedSoldValue,{r.Crm.ClosedSoldValue.ToString("F2", CultureInfo.InvariantCulture)},{CsvSafe(r.Crm.CurrencyCode)}");
        sb.AppendLine($"DisclosedCommissions,TotalAccrued,{r.DisclosedCommissions.TotalAccruedAmount.ToString("F2", CultureInfo.InvariantCulture)},Paid={r.DisclosedCommissions.TotalPaidAmount.ToString("F2", CultureInfo.InvariantCulture)};Remaining={r.DisclosedCommissions.TotalRemainingAmount.ToString("F2", CultureInfo.InvariantCulture)}");
        sb.AppendLine($"Chat,Conversations,{r.Chat.ConversationsInPeriod},HumanAssisted={r.Chat.HumanAssistedCount};AiReplies={r.Chat.AiRepliesReceivedInPeriod}");

        foreach (var broker in r.Crm.BrokerPerformance)
        {
            sb.AppendLine($"BrokerPerformance,{CsvSafe(broker.DisplayName)},{broker.ClosedDealValue.ToString("F2", CultureInfo.InvariantCulture)},Leads={broker.AssignedLeads};Sold={broker.SoldDeals};Conv={broker.ConversionRatePercent.ToString(CultureInfo.InvariantCulture)}%");
        }

        foreach (var dev in r.Crm.TopDevelopers)
        {
            sb.AppendLine($"TopDeveloper,{CsvSafe(dev.CompanyName)},{dev.ClosedDealValue.ToString("F2", CultureInfo.InvariantCulture)},Leads={dev.LeadsCount};Deals={dev.DealsCount};Sold={dev.SoldDealsCount}");
        }

        return sb.ToString();
    }

    /// <summary>Neutralizes CSV Formula Injection (=, +, -, @, tab, CR) and quotes safely per RFC 4180.</summary>
    public static string CsvSafe(string? value)
    {
        if (string.IsNullOrEmpty(value)) return string.Empty;
        var clean = value.Replace("\r", " ").Replace("\n", " ");
        if (clean.Length > 0 && clean[0] is '=' or '+' or '-' or '@' or '\t')
        {
            clean = "'" + clean;
        }

        return clean.Contains(',') || clean.Contains('"')
            ? $"\"{clean.Replace("\"", "\"\"")}\""
            : clean;
    }
}

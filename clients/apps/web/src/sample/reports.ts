import { CommissionStatus, DealStatus, LeadStatus, ProjectStatus, UnitStatus, type BrokerageEnterpriseReport, type CommissionReportSummary, type DealSummary, type DeveloperEnterpriseReport, type LeadSummary } from '@yallabroker/core';
import { commissionRecords } from './commissions';
import { crmDeals, crmLeads } from './crm';
import type { SampleState } from './data';
import { BROKERAGES, OWN_DEVELOPER } from './seed';

const percent = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10);
const sum = (deals: DealSummary[]) => deals.reduce((total, deal) => total + deal.dealValue, 0);
const isSold = (deal: DealSummary) => deal.status === DealStatus.Sold;
const isLost = (deal: DealSummary) => deal.status === DealStatus.Lost || deal.status === DealStatus.Rejected;
const isHeld = (deal: DealSummary) => deal.status === DealStatus.Reserved || deal.status === DealStatus.Contracted;
const ACCEPTED: number[] = [LeadStatus.Accepted, LeadStatus.Converted];

interface Period {
  from: string;
  to: string;
}

const periodOf = (url: URL): Period => ({
  from: url.searchParams.get('fromUtc') ?? new Date(Date.now() - 30 * 86_400_000).toISOString(),
  to: url.searchParams.get('toUtc') ?? new Date().toISOString(),
});

function crmOf(leads: LeadSummary[], deals: DealSummary[]) {
  const count = (...statuses: number[]) => leads.filter((lead) => statuses.includes(lead.status)).length;
  const sold = deals.filter(isSold);
  const lost = deals.filter(isLost);
  const active = deals.filter((deal) => !isSold(deal) && !isLost(deal));
  return {
    totalLeadsInPeriod: leads.length, pendingLeads: count(LeadStatus.Pending, LeadStatus.UnderReview), acceptedLeads: count(LeadStatus.Accepted), rejectedLeads: count(LeadStatus.Rejected), convertedLeads: count(LeadStatus.Converted),
    totalDealsInPeriod: deals.length, activeDeals: active.length, reservedDeals: deals.filter(isHeld).length, soldDeals: sold.length, lostOrRejectedDeals: lost.length,
    totalPipelineValue: sum(active), closedSoldValue: sum(sold), currencyCode: 'EGP',
    leadToDealConversionPercent: percent(count(LeadStatus.Converted), leads.length), dealWinRatePercent: percent(sold.length, sold.length + lost.length), leadsByStatus: [], dealsByStatus: [],
  };
}

function group<Key extends string>(items: { key: Key; name: string }[]) {
  return [...new Map(items.map((item) => [item.key, item.name])).entries()];
}

function totals(leads: LeadSummary[], deals: DealSummary[]) {
  return { leadsCount: leads.length, dealsCount: deals.length, soldDealsCount: deals.filter(isSold).length, closedDealValue: sum(deals.filter(isSold)) };
}

const byValue = <T extends { closedDealValue: number }>(rows: T[]) => rows.toSorted((a, b) => b.closedDealValue - a.closedDealValue);

const byProject = (leads: LeadSummary[], deals: DealSummary[]) =>
  byValue(group(leads.map((lead) => ({ key: lead.projectId, name: lead.projectName }))).map(([projectId, projectName]) => ({
    projectId, projectName, ...totals(leads.filter((lead) => lead.projectId === projectId), deals.filter((deal) => deal.projectId === projectId)),
  })));

function people(leads: LeadSummary[], deals: DealSummary[], ofLead: (lead: LeadSummary) => [string | null, string | null], ofDeal: (deal: DealSummary) => string | null) {
  const names = group(leads.flatMap((lead) => {
    const [key, name] = ofLead(lead);
    return key && name ? [{ key, name }] : [];
  }));
  return byValue(names.map(([userId, displayName]) => {
    const own = leads.filter((lead) => ofLead(lead)[0] === userId);
    const theirs = deals.filter((deal) => ofDeal(deal) === userId);
    const sold = theirs.filter(isSold);
    return {
      userId, displayName, assignedLeads: own.length, acceptedLeads: own.filter((lead) => ACCEPTED.includes(lead.status)).length,
      activeDeals: theirs.filter((deal) => !isSold(deal) && !isLost(deal)).length, soldDeals: sold.length, closedDealValue: sum(sold), conversionRatePercent: percent(sold.length, own.length),
    };
  }));
}

function commissionsOf(brokerageId: string | null): CommissionReportSummary {
  const records = commissionRecords().filter((record) => brokerageId === null || (record.brokerageTenantId === brokerageId && record.isDisclosedToBrokerage));
  const count = (status: number) => records.filter((record) => record.status === status).length;
  const total = (field: 'totalCommissionAmount' | 'paidAmount' | 'remainingAmount') => records.reduce((all, record) => all + record[field], 0);
  return {
    totalRecords: records.length, pendingCount: count(CommissionStatus.Pending), eligibleCount: count(CommissionStatus.Eligible), approvedCount: count(CommissionStatus.Approved), partiallyPaidCount: count(CommissionStatus.PartiallyPaid),
    paidCount: count(CommissionStatus.Paid), cancelledCount: count(CommissionStatus.Cancelled), totalAccruedAmount: total('totalCommissionAmount'), totalPaidAmount: total('paidAmount'), totalRemainingAmount: total('remainingAmount'), currencyCode: 'EGP',
  };
}

export function developerReport(url: URL, state: SampleState, knowledge: DeveloperEnterpriseReport['knowledge']): DeveloperEnterpriseReport {
  const { from, to } = periodOf(url);
  const inside = (at: string) => at >= from && at <= to;
  const leads = crmLeads().filter((lead) => inside(lead.submittedAtUtc));
  const deals = crmDeals().filter((deal) => inside(deal.closedAtUtc ?? deal.createdAtUtc));
  const units = (projectId: string | null, status?: number) => state.units.filter((unit) => (projectId === null || unit.projectId === projectId) && (status === undefined || unit.status === status));
  const days = Math.max(1, (Date.parse(to) - Date.parse(from)) / 86_400_000);
  // Chats and link opens grow with the length of the period.
  const scale = (perMonth: number) => Math.round((perMonth * Math.min(days, 180)) / 30);
  const links = state.projects.slice(0, 2).map((project, index) => {
    const leadsGenerated = leads.filter((lead) => lead.projectId === project.id).length;
    const teaserClicks = Math.max(scale(index === 0 ? 138 : 54), leadsGenerated);
    return { projectId: project.id, projectName: project.name, broadcastsGenerated: scale(index === 0 ? 9 : 5), teaserClicks, leadsGenerated, clickToLeadRatePercent: percent(leadsGenerated, teaserClicks) };
  });
  const clicks = links.reduce((all, row) => all + row.teaserClicks, 0);
  const viaLinks = links.reduce((all, row) => all + row.leadsGenerated, 0);
  return {
    developerTenantId: OWN_DEVELOPER.id, companyName: state.profile.companyName, fromUtc: from, toUtc: to, appliedDataScope: 3, generatedAtUtc: new Date().toISOString(),
    inventory: {
      totalProjects: state.projects.length, publishedProjects: state.projects.filter((project) => project.status === ProjectStatus.Published).length,
      totalUnits: units(null).length, availableUnits: units(null, UnitStatus.Available).length, reservedUnits: units(null, UnitStatus.Reserved).length, soldUnits: units(null, UnitStatus.Sold).length, unavailableUnits: units(null, UnitStatus.Suspended).length,
      publishedPostsInPeriod: state.posts.filter((post) => inside(post.createdAtUtc)).length, priceChangesInPeriod: Object.values(state.histories).flatMap((history) => history.prices).filter((change) => inside(change.changedAtUtc)).length,
      activeOffersCount: state.offers.filter((offer) => offer.isActive).length, privateVipPartnersCount: state.partners.length,
      projects: state.projects.map((project) => ({
        projectId: project.id, projectName: project.name, city: project.city, projectStatus: project.status, visibilityMode: project.visibilityMode,
        totalUnits: units(project.id).length, availableUnits: units(project.id, UnitStatus.Available).length, reservedUnits: units(project.id, UnitStatus.Reserved).length, soldUnits: units(project.id, UnitStatus.Sold).length, unavailableUnits: units(project.id, UnitStatus.Suspended).length,
        minAvailablePrice: project.fromPrice, totalSoldInventoryValue: units(project.id, UnitStatus.Sold).reduce((all, unit) => all + unit.price, 0), currencyCode: 'EGP', activeOffersCount: state.offers.filter((offer) => offer.projectId === project.id && offer.isActive).length,
      })),
    },
    crm: {
      ...crmOf(leads, deals),
      employeePerformance: people(leads, deals, (lead) => [lead.assignedEmployeeUserId, lead.assignedEmployeeDisplayName], (deal) => deal.responsibleEmployeeUserId),
      topBrokerages: byValue(group(leads.map((lead) => ({ key: lead.brokerageTenantId, name: lead.brokerageName }))).map(([companyId, companyName]) => ({
        companyId, companyName, ...totals(leads.filter((lead) => lead.brokerageTenantId === companyId), deals.filter((deal) => deal.brokerageTenantId === companyId)),
      }))),
      projectBreakdown: byProject(leads, deals),
    },
    commissions: commissionsOf(null),
    chat: { conversationsInPeriod: scale(44), aiActiveCount: scale(24), waitingForHumanCount: 1, humanActiveCount: scale(5), closedOrArchivedCount: scale(14), totalTakeoverEventsInPeriod: scale(9), aiMessagesInPeriod: scale(218), humanDeveloperMessagesInPeriod: scale(42), brokerMessagesInPeriod: scale(196), humanTakeoverRatePercent: 20.5 },
    whatsAppEffectiveness: { totalBroadcastsGenerated: links.reduce((all, row) => all + row.broadcastsGenerated, 0), totalTeaserClicks: clicks, totalLeadsInPeriod: viaLinks, overallClickToLeadRatePercent: percent(viaLinks, clicks), byProject: links },
    knowledge,
  };
}

export function brokerageReport(url: URL, state: SampleState, accessibleKnowledgeDocsCount: number): BrokerageEnterpriseReport {
  const { from, to } = periodOf(url);
  const { id, name } = BROKERAGES.nile;
  const leads = crmLeads().filter((lead) => lead.brokerageTenantId === id && lead.submittedAtUtc >= from && lead.submittedAtUtc <= to);
  const deals = crmDeals().filter((deal) => deal.brokerageTenantId === id && (deal.closedAtUtc ?? deal.createdAtUtc) >= from && (deal.closedAtUtc ?? deal.createdAtUtc) <= to);
  return {
    brokerageTenantId: id, companyName: name, fromUtc: from, toUtc: to, appliedDataScope: 3, isPlatformVip: true, generatedAtUtc: new Date().toISOString(),
    crm: {
      ...crmOf(leads, deals),
      brokerPerformance: people(leads, deals, (lead) => [lead.brokerUserId, lead.brokerDisplayName], (deal) => deal.brokerUserId),
      topDevelopers: [{ companyId: OWN_DEVELOPER.id, companyName: state.profile.companyName, ...totals(leads, deals) }],
      topProjects: byProject(leads, deals),
    },
    disclosedCommissions: commissionsOf(id),
    chat: { conversationsInPeriod: 19, humanAssistedCount: 5, brokerMessagesInPeriod: 88, aiRepliesReceivedInPeriod: 74, humanRepliesReceivedInPeriod: 22 },
    accessibleKnowledgeDocsCount,
  };
}

/** The same figures as the page, as a file for Excel. */
export function reportCsv(report: DeveloperEnterpriseReport | BrokerageEnterpriseReport) {
  const { crm } = report;
  const rows: (string | number)[][] = [
    ['البيان', 'الرقم'],
    ['عملاء', crm.totalLeadsInPeriod], ['صفقات', crm.totalDealsInPeriod], ['بيعات', crm.soldDeals], ['قيمة المبيعات', crm.closedSoldValue],
    ...('projectBreakdown' in crm ? crm.projectBreakdown : crm.topProjects).map((row) => [row.projectName, row.closedDealValue]),
  ];
  return `\uFEFF${rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n')}\n`;
}

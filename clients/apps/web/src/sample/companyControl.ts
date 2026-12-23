import {
  CompanyType, DealStatus, PriceApprovalStatus, TargetSubject, UnitStatus,
  type CommissionObjection, type CompanyLogItem, type PriceApproval, type SalesTarget, type SaveSalesTarget,
} from '@yallabroker/core';
import { commissionRecords } from './commissions';
import { crmDeals, crmLeads } from './crm';
import { SAMPLE_USERS, type SampleState } from './data';
import { brokerageMembers } from './extra';
import { done, json, pageOf, problem } from './respond';

type Company = 'developer' | 'brokerage';

const HOUR = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
const monthStart = () => `${new Date().toISOString().slice(0, 7)}-01`;

const objections = new Map<string, CommissionObjection[]>();
let maxDropPercent: number | null = 5;
let approvals: PriceApproval[] = [];
let targets: Record<Company, SalesTarget[]> = { developer: [], brokerage: [] };

const csv = (rows: unknown[][]) =>
  new Response(`\uFEFF${rows.map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n')}`, { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });

export function startSampleCompanyControl(state: SampleState) {
  const unit = state.units.find(({ status }) => status === UnitStatus.Available);
  const seller = state.members.find(({ isCompanyOwner }) => !isCompanyOwner);
  approvals = unit && seller
    ? [{ id: 'pa-1', projectId: unit.projectId, projectName: unit.projectName, unitId: unit.id, unitCode: unit.code, currentPrice: unit.price, newPrice: Math.round(unit.price * 0.9), currencyCode: 'EGP', note: 'العميل هيدفع كاش', requestedByName: seller.fullName, createdAtUtc: ago(3), status: PriceApprovalStatus.Waiting, decidedByName: null, decidedAtUtc: null, decisionReason: null }]
    : [];
  const record = commissionRecords().find(({ brokerageTenantId }) => brokerageTenantId === SAMPLE_USERS.brokerage.companyId);
  objections.clear();
  if (record) objections.set(record.id, [{ id: 'ob-1', openedByName: SAMPLE_USERS.brokerage.fullName, message: 'اتفقنا على نسبة أعلى للوحدة دي، راجعوها من فضلكم.', createdAtUtc: ago(20), reply: null, repliedByName: null, repliedAtUtc: null }]);

  const goal = (company: Company, index: number, subject: SalesTarget['subject'], subjectId: string, subjectName: string): SalesTarget =>
    ({ id: `tg-${company}-${index}`, month: monthStart(), subject, subjectId, subjectName, deals: 3 + index, salesValue: index === 0 ? 20_000_000 : 0, dealsDone: 0, salesDone: 0 });
  targets = {
    developer: [
      ...(seller ? [goal('developer', 0, TargetSubject.Employee, seller.userId, seller.fullName)] : []),
      goal('developer', 1, TargetSubject.Brokerage, SAMPLE_USERS.brokerage.companyId ?? '', SAMPLE_USERS.brokerage.companyName ?? 'Nile Horizon Properties'),
    ],
    brokerage: brokerageMembers(state).slice(0, 2).map((member, index) => goal('brokerage', index, TargetSubject.Employee, member.userId, member.fullName)),
  };
}

/** Counts the sold deals of the month, as the server does. */
function withProgress(target: SalesTarget, company: Company): SalesTarget {
  const sold = crmDeals().filter((deal) =>
    deal.status === DealStatus.Sold && (deal.closedAtUtc ?? deal.createdAtUtc).startsWith(target.month.slice(0, 7))
    && (target.subject === TargetSubject.Brokerage ? deal.brokerageTenantId : company === 'developer' ? deal.responsibleEmployeeUserId : deal.brokerUserId) === target.subjectId);
  return { ...target, dealsDone: sold.length, salesDone: sold.reduce((sum, deal) => sum + deal.dealValue, 0) };
}

function logOf(state: SampleState, company: Company): CompanyLogItem[] {
  const names = (company === 'developer' ? state.members : brokerageMembers(state)).map(({ fullName }) => fullName);
  const row = (index: number, hours: number, action: string, entityType: string, before: object | null, after: object | null): CompanyLogItem => ({
    id: index, timestampUtc: ago(hours), action, entityType, entityId: `e-${index}`, actorName: names[index % names.length] ?? null, before: before && JSON.stringify(before), after: after && JSON.stringify(after), refused: false,
  });
  const shared = [row(1, 2, 'SALES_TARGET_SAVED', 'SalesTarget', null, { Name: names[1], Deals: 4 }), row(2, 9, 'TEAM_INVITATION_SENT', 'Invitation', null, null)];
  return company === 'developer'
    ? [...shared, row(3, 5, 'UNIT_PRICE_CHANGED', 'Unit', { Price: 6_400_000 }, { Price: 6_250_000 }), row(4, 26, 'UNIT_STATUS_CHANGED', 'Unit', { Status: 1 }, { Status: 2 }), row(5, 30, 'CLIENTS_EXPORTED', 'Lead', null, { Rows: 14 }), row(6, 50, 'COMMISSION_PAYMENT_RECORDED', 'CommissionRecord', null, { Amount: 150_000 })].sort((a, b) => b.timestampUtc.localeCompare(a.timestampUtc))
    : [...shared, row(3, 4, 'LEAD_REGISTERED', 'Lead', null, null), row(4, 28, 'CLIENTS_MOVED', 'Lead', null, { Clients: 3 }), row(5, 44, 'COMMISSION_OBJECTION_OPENED', 'CommissionRecord', null, null)].sort((a, b) => b.timestampUtc.localeCompare(a.timestampUtc));
}

const AREAS: Record<string, string[]> = { units: ['Unit', 'Project'], clients: ['Lead', 'Deal', 'SalesTarget'], money: ['CommissionRecord'], team: ['Invitation'] };

export function handleSampleCompanyControl(method: string, path: string, url: URL, state: SampleState, body: Record<string, unknown>): Response | null {
  const user = SAMPLE_USERS[state.persona];
  const company: Company = user.companyType === CompanyType.Developer ? 'developer' : 'brokerage';
  const [, area, kind, id = '', action] = path.split('/');

  if (area === 'commissions' && kind === 'records' && action === 'objections') {
    const list = objections.get(id) ?? [];
    if (method === 'GET') return json(list);
    if (list.some(({ reply }) => reply === null)) return problem(409, 'OBJECTION_ALREADY_OPEN');
    const item: CommissionObjection = { id: `ob-${Date.now()}`, openedByName: user.fullName, message: String(body.text), createdAtUtc: new Date().toISOString(), reply: null, repliedByName: null, repliedAtUtc: null };
    objections.set(id, [item, ...list]);
    return json(item, 201);
  }
  if (area === 'commissions' && kind === 'objections') {
    const item = [...objections.values()].flat().find((entry) => entry.id === id);
    if (!item) return problem(404, 'OBJECTION_NOT_FOUND');
    return json(Object.assign(item, { reply: String(body.text), repliedByName: user.fullName, repliedAtUtc: new Date().toISOString() }));
  }

  if (path === '/crm/leads/export') {
    const mine = crmLeads().filter((lead) => company === 'developer' || lead.brokerageTenantId === user.companyId);
    return csv([['Number', 'Client', 'Phone', 'Project', 'Brokerage', 'Registered'], ...mine.map((lead) => [lead.referenceCode, lead.customerFullName, lead.customerPhone, lead.projectName, lead.brokerageName, lead.submittedAtUtc])]);
  }
  if (path === '/developer/units/export') {
    const units = state.units.filter(({ projectId }) => projectId === url.searchParams.get('projectId'));
    return csv([['Project', 'Unit', 'Area', 'Price', 'Status'], ...units.map((unit) => [unit.projectName, unit.code, unit.areaSqm, unit.price, unit.status])]);
  }
  if (path === '/team/company-log') {
    const types = AREAS[url.searchParams.get('area') ?? ''];
    return json(pageOf(logOf(state, company).filter(({ entityType }) => !types || types.includes(entityType)), url, 50));
  }

  if (area === 'crm' && kind === 'targets') {
    if (method === 'DELETE') {
      targets[company] = targets[company].filter((target) => target.id !== id);
      return done();
    }
    let month = url.searchParams.get('month') ?? monthStart();
    if (method === 'PUT') {
      const wanted = body as unknown as SaveSalesTarget;
      month = wanted.month;
      const people = company === 'developer' ? state.members : brokerageMembers(state);
      const subjectName = people.find(({ userId }) => userId === wanted.subjectId)?.fullName ?? crmLeads().find(({ brokerageTenantId }) => brokerageTenantId === wanted.subjectId)?.brokerageName;
      if (!subjectName) return problem(404, 'TARGET_SUBJECT_NOT_FOUND');
      const others = targets[company].filter((target) => target.month !== month || target.subjectId !== wanted.subjectId);
      targets[company] = [...others, { ...wanted, id: `tg-${Date.now()}`, subjectName, dealsDone: 0, salesDone: 0 }];
    }
    return json(targets[company].filter((target) => target.month === month).map((target) => withProgress(target, company)));
  }

  if (path === '/developer/price-rule') {
    if (method === 'PUT') maxDropPercent = body.maxDropPercent === null ? null : Number(body.maxDropPercent);
    return json({ maxDropPercent });
  }
  if (path === '/developer/price-approvals') return json(approvals);
  if (area === 'developer' && kind === 'price-approvals') {
    const item = approvals.find((approval) => approval.id === id);
    if (!item) return problem(404, 'PRICE_APPROVAL_NOT_FOUND');
    if (item.status !== PriceApprovalStatus.Waiting) return problem(409, 'PRICE_APPROVAL_CLOSED');
    const unit = state.units.find((entry) => entry.id === item.unitId);
    if (body.approve && unit) unit.price = item.newPrice;
    return json(Object.assign(item, { status: body.approve ? PriceApprovalStatus.Approved : PriceApprovalStatus.Refused, decisionReason: body.reason ?? null, decidedByName: user.fullName, decidedAtUtc: new Date().toISOString() }));
  }
  return null;
}

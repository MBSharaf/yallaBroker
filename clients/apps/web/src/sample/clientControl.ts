import { LeadStatus, UnitHoldStatus, UnitStatus, type ClientRules, type FollowUp, type UnitHold } from '@yallabroker/core';
import { crmDeals, crmLeads } from './crm';
import { SAMPLE_USERS, type SampleState } from './data';
import { brokerageMembers } from './extra';
import { done, json, problem } from './respond';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let rules: ClientRules = { protectionDays: 90, responseHours: 24 };
let followUps: (FollowUp & { persona: SampleState['persona'] })[] = [];
let holds: UnitHold[] = [];

/** Leads carry what the server would work out from the rules of the developer. */
export function startSampleClientControl(state: SampleState) {
  for (const lead of crmLeads()) {
    const registered = Date.parse(lead.submittedAtUtc);
    const waits = lead.status === LeadStatus.Pending || lead.status === LeadStatus.UnderReview;
    lead.protectedUntilUtc = lead.status === LeadStatus.Rejected || lead.status === LeadStatus.Converted ? null : new Date(registered + rules.protectionDays * DAY).toISOString();
    lead.responseDueAtUtc = waits ? new Date(registered + rules.responseHours * HOUR).toISOString() : null;
  }

  const mine = crmLeads().filter((lead) => lead.brokerageTenantId === SAMPLE_USERS.brokerage.companyId);
  followUps = (['brokerage', 'developer'] as const).flatMap((persona) => {
    const lead = (persona === 'brokerage' ? mine : crmLeads())[0];
    const user = SAMPLE_USERS[persona];
    return lead
      ? [{ id: `fu-${persona}`, persona, leadId: lead.id, leadReferenceCode: lead.referenceCode, customerFullName: lead.customerFullName, assignedUserId: user.userId, assignedDisplayName: user.fullName, title: persona === 'brokerage' ? 'اتصل بيه وأكد ميعاد المعاينة' : 'ابعتله خطة السداد', dueAtUtc: new Date(Date.now() + 5 * HOUR).toISOString(), doneAtUtc: null }]
      : [];
  });

  const free = state.units.filter((unit) => unit.status === UnitStatus.Available).slice(1, 3);
  holds = free.map((unit, index) => ({
    id: `hold-${index + 1}`, developerName: state.profile.companyName, brokerageTenantId: SAMPLE_USERS.brokerage.companyId ?? '', brokerageName: 'Nile Horizon Properties',
    requestedByName: SAMPLE_USERS.brokerage.fullName, projectId: unit.projectId, projectName: unit.projectName, unitId: unit.id, unitCode: unit.code,
    leadId: null, customerFullName: index === 0 ? (mine[0]?.customerFullName ?? null) : null, hours: index === 0 ? 24 : 48,
    note: index === 0 ? 'العميل هيعاين بكرة' : null, status: index === 0 ? UnitHoldStatus.Requested : UnitHoldStatus.Active, decisionReason: null,
    decidedByName: index === 0 ? null : SAMPLE_USERS.developer.fullName, requestedAtUtc: new Date(Date.now() - (index + 1) * 3 * HOUR).toISOString(),
    endsAtUtc: index === 0 ? null : new Date(Date.now() + 40 * HOUR).toISOString(),
  }));
  if (free[1]) free[1].status = UnitStatus.Reserved;
}

const digits = (phone: string) => phone.replace(/\D/g, '').replace(/^(00)?20/, '').replace(/^0+/, '');

/** The same person on the same project, held by an earlier registration. */
export const holderOf = (projectId: string, phone: string) =>
  crmLeads().find((lead) => lead.projectId === projectId && digits(lead.customerPhone) === digits(phone) && lead.status !== LeadStatus.Rejected && lead.status !== LeadStatus.Archived);

export const timingOfNewLead = (now: number) => ({
  protectedUntilUtc: new Date(now + rules.protectionDays * DAY).toISOString(),
  responseDueAtUtc: new Date(now + rules.responseHours * HOUR).toISOString(),
});

export function handleSampleClientControl(method: string, path: string, url: URL, state: SampleState, body: Record<string, unknown>): Response | null {
  const user = SAMPLE_USERS[state.persona];
  if (path === '/crm/client-rules') {
    if (method === 'PUT') rules = { protectionDays: Number(body.protectionDays), responseHours: Number(body.responseHours) };
    return json(rules);
  }

  if (path === '/crm/clients/move') {
    const to = { id: String(body.toUserId), name: '' };
    const leads = crmLeads().filter((lead) => lead.brokerUserId === body.fromUserId);
    const deals = crmDeals().filter((deal) => deal.brokerUserId === body.fromUserId);
    if (leads.length + deals.length === 0) return problem(404, 'NO_CLIENTS_TO_MOVE');
    to.name = brokerageMembers(state).find((member) => member.userId === to.id)?.fullName ?? '';
    for (const item of [...leads, ...deals]) Object.assign(item, { brokerUserId: to.id, brokerDisplayName: to.name });
    return json({ clients: leads.length, deals: deals.length });
  }

  if (path === '/crm/follow-ups') {
    const leadId = url.searchParams.get('leadId');
    return json(followUps.filter((item) => item.persona === state.persona && (leadId ? item.leadId === leadId : !item.doneAtUtc)));
  }
  const planned = /^\/crm\/leads\/([^/]+)\/follow-ups$/.exec(path);
  if (planned) {
    const lead = crmLeads().find(({ id }) => id === planned[1]);
    if (!lead) return problem(404, 'LEAD_NOT_FOUND');
    const item = { id: `fu-${Date.now()}`, persona: state.persona, leadId: lead.id, leadReferenceCode: lead.referenceCode, customerFullName: lead.customerFullName, assignedUserId: user.userId, assignedDisplayName: user.fullName, title: String(body.title), dueAtUtc: String(body.dueAtUtc), doneAtUtc: null };
    followUps.unshift(item);
    return json(item, 201);
  }
  const followUp = /^\/crm\/follow-ups\/([^/]+)/.exec(path)?.[1];
  if (followUp) {
    if (method === 'DELETE') {
      followUps = followUps.filter(({ id }) => id !== followUp);
      return done();
    }
    const item = followUps.find(({ id }) => id === followUp);
    if (item) item.doneAtUtc = new Date().toISOString();
    return item ? json(item) : problem(404, 'FOLLOW_UP_NOT_FOUND');
  }

  return path.startsWith('/crm/unit-holds') ? handleHolds(method, path, state, body) : null;
}

function handleHolds(method: string, path: string, state: SampleState, body: Record<string, unknown>): Response {
  const user = SAMPLE_USERS[state.persona];
  if (method === 'GET') return json(holds);
  const now = Date.now();
  if (path === '/crm/unit-holds') {
    const unit = state.units.find(({ id }) => id === body.unitId);
    if (!unit) return problem(404, 'UNIT_NOT_FOUND');
    if (holds.some((hold) => hold.unitId === unit.id && hold.status <= UnitHoldStatus.Active)) return problem(409, 'UNIT_HOLD_ALREADY_OPEN');
    const lead = crmLeads().find(({ id }) => id === body.leadId);
    const hold: UnitHold = {
      id: `hold-${now}`, developerName: state.profile.companyName, brokerageTenantId: user.companyId ?? '', brokerageName: user.companyName ?? '', requestedByName: user.fullName,
      projectId: unit.projectId, projectName: unit.projectName, unitId: unit.id, unitCode: unit.code, leadId: lead?.id ?? null, customerFullName: lead?.customerFullName ?? null,
      hours: Number(body.hours), note: (body.note as string | null) ?? null, status: UnitHoldStatus.Requested, decisionReason: null, decidedByName: null, requestedAtUtc: new Date(now).toISOString(), endsAtUtc: null,
    };
    holds.unshift(hold);
    return json(hold, 201);
  }

  const [, , , id, action] = path.split('/');
  const hold = holds.find((item) => item.id === id);
  if (!hold) return problem(404, 'UNIT_HOLD_NOT_FOUND');
  const unit = state.units.find((item) => item.id === hold.unitId);
  if (action === 'release') {
    if (hold.status === UnitHoldStatus.Active && unit) unit.status = UnitStatus.Available;
    hold.status = UnitHoldStatus.Released;
  } else if (body.approve === true) {
    if (unit?.status !== UnitStatus.Available) return problem(409, 'UNIT_ALREADY_LOCKED');
    unit.status = UnitStatus.Reserved;
    Object.assign(hold, { status: UnitHoldStatus.Active, endsAtUtc: new Date(now + hold.hours * HOUR).toISOString() });
  } else {
    Object.assign(hold, { status: UnitHoldStatus.Refused, decisionReason: String(body.reason) });
  }
  hold.decidedByName = user.fullName;
  return json(hold);
}

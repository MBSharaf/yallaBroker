import {
  canOfferDealFor,
  DealStatus,
  LeadReviewDecision,
  LeadStatus,
  UnitStatus,
  type CilReceipt,
  type CrmNote,
  type DealDetail,
  type DealSummary,
  type LeadDetail,
  type LeadSummary,
  type MyBusinessPipeline,
  type Unit,
} from '@yallabroker/core';
import { holderOf, timingOfNewLead } from './clientControl';
import { SAMPLE_USERS, type SampleState } from './data';
import { done, json, pageOf, pdfUrl, problem } from './respond';
import { seedCrm } from './seed';


interface SampleCrmStore {
  leads: LeadDetail[];
  deals: DealDetail[];
}

const store: SampleCrmStore = { leads: [], deals: [] };

export function startSampleCrm(units: Unit[]) {
  Object.assign(store, seedCrm(units));
}

export const crmLeads = () => store.leads.map((lead) => lead.summary);
export const crmDeals = () => store.deals.map((deal) => deal.summary);

const newCode = () => Math.random().toString(16).slice(2, 8).toUpperCase().padEnd(6, '0');

export function getSampleCrmMetrics(brokerageId?: string) {
  const leads = crmLeads().filter((l) => l.status !== LeadStatus.Archived && (!brokerageId || l.brokerageTenantId === brokerageId));
  const deals = crmDeals().filter((d) => !brokerageId || d.brokerageTenantId === brokerageId);
  return {
    totalLeads: leads.length,
    pendingLeads: leads.filter((l) => l.status === LeadStatus.Pending || l.status === LeadStatus.UnderReview).length,
    activeLeads: leads.filter(
      (l) =>
        l.status === LeadStatus.Pending ||
        l.status === LeadStatus.UnderReview ||
        l.status === LeadStatus.Accepted ||
        l.status === LeadStatus.UpdateRequested,
    ).length,
    totalDeals: deals.length,
    completedDeals: deals.filter((d) => d.status === DealStatus.Sold).length,
  };
}

const ANSWER_DAYS = 7;

const openDealOf = (leadId: string) => crmDeals().find((deal) => deal.leadId === leadId && deal.status !== DealStatus.Lost && deal.status !== DealStatus.Rejected);

/** A new deal for a registered client. */
function dealFrom({ summary: lead }: LeadDetail, body: Record<string, unknown>, status: DealSummary['status'], user: (typeof SAMPLE_USERS)[SampleState['persona']], now: string): DealDetail {
  const id = `deal-${Date.now().toString(36)}`;
  const dealReference = `DL-${now.slice(0, 10).replace(/-/g, '')}-${newCode()}`;
  const { developerTenantId, developerName, brokerageTenantId, brokerageName, brokerUserId, brokerDisplayName, projectId, projectName, unitId, unitCode, customerFullName, customerPhone } = lead;
  return {
    summary: {
      id, dealReference, leadId: lead.id, leadReferenceCode: lead.referenceCode,
      developerTenantId, developerName, brokerageTenantId, brokerageName, brokerUserId, brokerDisplayName, projectId, projectName, unitId, unitCode, customerFullName, customerPhone,
      dealValue: Number(body.dealValue ?? lead.customerBudget ?? 0), currencyCode: String(body.currencyCode ?? 'EGP'), disclosedCommissionNote: (body.disclosedCommissionNote as string) ?? null,
      status, statusReason: null, responsibleEmployeeUserId: lead.assignedEmployeeUserId, responsibleEmployeeDisplayName: lead.assignedEmployeeDisplayName,
      reservedAtUtc: null, contractedAtUtc: null, closedAtUtc: null, lastNotePreview: null, lastActivityAtUtc: now, createdAtUtc: now, rowVersion: `dv-${Date.now()}`,
    },
    notes: [],
    history: [{
      id: `dh-${Date.now()}`, actorUserId: user.userId, actorDisplayName: user.fullName, actorCompanyType: user.companyType,
      eventType: 'DEAL_CREATED', fromStatus: null, toStatus: status, summary: `الصفقة ${dealReference} اتعملت`, occurredAtUtc: now,
    }],
    documents: [],
  };
}

function redactLeadForPersona(detail: LeadDetail, persona: SampleState['persona']): LeadDetail {
  if (persona !== 'brokerage') return detail;
  return { ...detail, notes: detail.notes.filter((n) => !n.isInternal) };
}

function redactDealForPersona(detail: DealDetail, persona: SampleState['persona']): DealDetail {
  if (persona !== 'brokerage') return detail;
  return {
    ...detail,
    notes: detail.notes.filter((n) => !n.isInternal),
    documents: detail.documents.filter((d) => !d.isInternal),
  };
}

export function handleSampleCrm(
  method: string,
  path: string,
  urlObj: URL,
  state: SampleState,
  body: Record<string, unknown>,
): Response | null {
  const now = new Date().toISOString();
  const user = SAMPLE_USERS[state.persona];
  const isBroker = state.persona === 'brokerage';
  // A brokerage only ever sees its own clients and deals.
  const isMine = (item: { brokerageTenantId: string }) => !isBroker || item.brokerageTenantId === user.companyId;
  const allLeads = crmLeads().filter(isMine);
  const allDeals = crmDeals().filter(isMine);
  if (state.persona === 'admin') return problem(403, 'ACCESS_FORBIDDEN');

  // POST /crm/leads -> Certified CIL Receipt
  if (path === '/crm/leads' && method === 'POST') {
    const project = state.projects.find((p) => p.id === body.projectId) ?? state.projects[0];
    const unit = body.unitId ? state.units.find((u) => u.id === body.unitId) : undefined;
    const holder = holderOf(project?.id ?? '', String(body.customerPhone ?? ''));
    if (holder) return problem(409, isMine(holder) ? 'CLIENT_ALREADY_IN_YOUR_COMPANY' : 'CLIENT_ALREADY_PROTECTED');
    const id = `lead-${Date.now().toString(36)}`;
    const ref = `CIL-${now.slice(0, 10).replace(/-/g, '')}-${newCode()}`;
    const summary: LeadSummary = {
      id,
      referenceCode: ref,
      developerTenantId: 'c-palm-crest',
      developerName: state.profile.companyName,
      brokerageTenantId: 'c-nile-horizon',
      brokerageName: 'Nile Horizon Properties',
      brokerUserId: user.userId,
      brokerDisplayName: user.fullName,
      projectId: project?.id ?? 'p-palm-crest',
      projectName: project?.name ?? 'Palm Crest East',
      unitId: unit?.id ?? null,
      unitCode: unit?.code ?? null,
      customerFullName: String(body.customerFullName ?? '').trim(),
      customerPhone: String(body.customerPhone ?? '').trim(),
      customerEmail: (body.customerEmail as string) ?? null,
      customerBudget: typeof body.customerBudget === 'number' ? body.customerBudget : null,
      currencyCode: String(body.currencyCode ?? 'EGP'),
      leadSource: String(body.leadSource ?? 'علاقات البروكر'),
      submittedAtUtc: now,
      status: LeadStatus.Pending,
      canBrokerEditCoreFields: true,
      rejectionReason: null,
      updateRequestMessage: null,
      assignedEmployeeUserId: null,
      assignedEmployeeDisplayName: null,
      convertedDealId: null,
      lastNotePreview: (body.initialNote as string) ?? null,
      lastActivityAtUtc: now,
      rowVersion: `lv-${Date.now()}`,
      ...timingOfNewLead(Date.now()),
    };
    const initialNote = typeof body.initialNote === 'string' && body.initialNote.trim() ? body.initialNote.trim() : null;
    store.leads.unshift({
      summary,
      notes: initialNote
        ? [
            {
              id: `ln-${Date.now()}`,
              authorUserId: user.userId,
              authorDisplayName: user.fullName,
              authorCompanyType: user.companyType,
              content: initialNote,
              isInternal: false,
              createdAtUtc: now,
            },
          ]
        : [],
      history: [
        {
          id: `lh-${Date.now()}`,
          actorUserId: user.userId,
          actorDisplayName: user.fullName,
          actorCompanyType: user.companyType,
          eventType: 'LEAD_REGISTERED',
          fromStatus: null,
          toStatus: LeadStatus.Pending,
          summary: `سجل العميل برقم ${ref}`,
          occurredAtUtc: now,
        },
      ],
    });

    const receipt: CilReceipt = {
      leadId: id,
      referenceCode: ref,
      submittedAtUtc: now,
      developerName: summary.developerName,
      projectName: summary.projectName,
      unitCode: summary.unitCode,
      brokerageName: summary.brokerageName,
      brokerDisplayName: summary.brokerDisplayName,
      customerFullName: summary.customerFullName,
      status: LeadStatus.Pending,
      protectedUntilUtc: summary.protectedUntilUtc,
      responseDueAtUtc: summary.responseDueAtUtc,
    };
    return json(receipt, 201);
  }

  // GET /crm/leads
  if (path === '/crm/leads' && method === 'GET') {
    const search = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    const status = urlObj.searchParams.get('status');
    const items = allLeads
      .filter((l) => (!status ? l.status !== LeadStatus.Archived : l.status === Number(status)))
      .filter(
        (l) =>
          !search ||
          l.referenceCode.toLowerCase().includes(search) ||
          l.customerFullName.toLowerCase().includes(search) ||
          l.projectName.toLowerCase().includes(search) ||
          l.brokerageName.toLowerCase().includes(search),
      );
    return json(pageOf(items, urlObj, 50));
  }

  // GET /crm/leads/:id
  const leadMatch = /^\/crm\/leads\/([^/]+)$/.exec(path);
  if (leadMatch && method !== 'PUT') {
    const found = store.leads.find((l) => l.summary.id === leadMatch[1]);
    if (!found || !isMine(found.summary)) return problem(404, 'LEAD_NOT_FOUND');
    if (method === 'GET') return json(redactLeadForPersona(found, state.persona));
    if (method === 'DELETE') {
      found.summary.status = LeadStatus.Archived;
      return done();
    }
  }

  // The developer corrects a client at any time. The broker only before the developer decides.
  const editMatch = /^\/crm\/leads\/([^/]+)(\/broker-update)?$/.exec(path);
  if (editMatch && method === 'PUT') {
    const found = store.leads.find((l) => l.summary.id === editMatch[1]);
    if (!found || !isMine(found.summary)) return problem(404, 'LEAD_NOT_FOUND');
    if (isBroker && !found.summary.canBrokerEditCoreFields) return problem(409, 'LEAD_CORE_LOCKED');
    const unit = state.units.find((u) => u.id === body.unitId);
    Object.assign(found.summary, {
      customerFullName: String(body.customerFullName ?? found.summary.customerFullName),
      customerPhone: String(body.customerPhone ?? found.summary.customerPhone),
      customerEmail: (body.customerEmail as string) ?? null,
      customerBudget: (body.customerBudget as number) ?? null,
      leadSource: (body.leadSource as string) ?? found.summary.leadSource,
      ...(unit && { unitId: unit.id, unitCode: unit.code }),
      status: isBroker && found.summary.status === LeadStatus.UpdateRequested ? LeadStatus.Pending : found.summary.status,
      lastActivityAtUtc: now,
    });
    return json(found.summary);
  }

  // POST /crm/leads/:id/review
  const reviewMatch = /^\/crm\/leads\/([^/]+)\/review$/.exec(path);
  if (reviewMatch && method === 'POST') {
    const found = store.leads.find((l) => l.summary.id === reviewMatch[1]);
    if (!found) return problem(404, 'LEAD_NOT_FOUND');
    const decision = Number(body.decision);
    const reason = (body.reasonOrMessage as string) ?? null;
    const prev = found.summary.status;
    if (decision === LeadReviewDecision.Accept) {
      found.summary.status = LeadStatus.Accepted;
      found.summary.canBrokerEditCoreFields = false;
    } else if (decision === LeadReviewDecision.Reject) {
      found.summary.status = LeadStatus.Rejected;
      found.summary.rejectionReason = reason;
      found.summary.canBrokerEditCoreFields = false;
    } else if (decision === LeadReviewDecision.RequestUpdate) {
      found.summary.status = LeadStatus.UpdateRequested;
      found.summary.updateRequestMessage = reason;
      found.summary.canBrokerEditCoreFields = true;
    } else {
      found.summary.status = LeadStatus.UnderReview;
    }
    found.summary.responseDueAtUtc = null;
    found.summary.lastActivityAtUtc = now;
    found.history.unshift({
      id: `lh-${Date.now()}`,
      actorUserId: user.userId,
      actorDisplayName: user.fullName,
      actorCompanyType: user.companyType,
      eventType: 'LEAD_REVIEWED',
      fromStatus: prev,
      toStatus: found.summary.status,
      summary: reason ? `قرار المطور: ${reason}` : 'المطور غيّر حالة العميل',
      occurredAtUtc: now,
    });
    return json(found.summary);
  }

  // POST /crm/leads/:id/assign
  const assignMatch = /^\/crm\/leads\/([^/]+)\/assign$/.exec(path);
  if (assignMatch && method === 'POST') {
    const found = store.leads.find((l) => l.summary.id === assignMatch[1]);
    if (!found) return problem(404, 'LEAD_NOT_FOUND');
    const member = state.members.find((m) => m.userId === body.employeeUserId);
    found.summary.assignedEmployeeUserId = String(body.employeeUserId ?? '');
    found.summary.assignedEmployeeDisplayName = member?.fullName ?? 'مسؤول مبيعات';
    found.summary.lastActivityAtUtc = now;
    return json(found.summary);
  }

  // POST /crm/leads/:id/notes
  const leadNoteMatch = /^\/crm\/leads\/([^/]+)\/notes$/.exec(path);
  if (leadNoteMatch && method === 'POST') {
    const found = store.leads.find((l) => l.summary.id === leadNoteMatch[1]);
    if (!found) return problem(404, 'LEAD_NOT_FOUND');
    const isInternal = Boolean(body.isInternal);
    if (isBroker && isInternal) {
      return problem(403, 'INTERNAL_NOTES_DEVELOPER_ONLY');
    }
    const note: CrmNote = {
      id: `ln-${Date.now()}`,
      authorUserId: user.userId,
      authorDisplayName: user.fullName,
      authorCompanyType: user.companyType,
      content: String(body.content ?? ''),
      isInternal,
      createdAtUtc: now,
    };
    found.notes.unshift(note);
    if (!isInternal) found.summary.lastNotePreview = note.content.slice(0, 120);
    found.summary.lastActivityAtUtc = now;
    return json(note, 201);
  }

  // POST /crm/leads/:id/convert
  const convertMatch = /^\/crm\/leads\/([^/]+)\/convert$/.exec(path);
  if (convertMatch && method === 'POST') {
    const found = store.leads.find((l) => l.summary.id === convertMatch[1]);
    if (!found) return problem(404, 'LEAD_NOT_FOUND');
    if (found.summary.convertedDealId) return problem(409, 'LEAD_ALREADY_CONVERTED');
    if (openDealOf(found.summary.id)) return problem(409, 'DEAL_ALREADY_OPEN');
    const createdDeal = dealFrom(found, body, DealStatus.Accepted, user, now);
    const dealId = createdDeal.summary.id;
    found.summary.status = LeadStatus.Converted;
    found.summary.canBrokerEditCoreFields = false;
    found.summary.convertedDealId = dealId;
    store.deals.unshift(createdDeal);
    return json(createdDeal, 201);
  }

  // A broker offers a deal, and the developer answers within 7 days.
  if (path === '/crm/deals/offers' && method === 'POST') {
    const found = store.leads.find((l) => l.summary.id === body.leadId);
    if (!isBroker) return problem(403, 'BROKERAGE_ONLY');
    if (!found || !isMine(found.summary)) return problem(404, 'LEAD_NOT_FOUND');
    if (openDealOf(found.summary.id)) return problem(409, 'DEAL_ALREADY_OPEN');
    if (!canOfferDealFor(found.summary)) return problem(409, 'LEAD_NOT_CONVERTIBLE');
    const unit = state.units.find((u) => u.id === (body.unitId ?? found.summary.unitId));
    if (unit && unit.status !== UnitStatus.Available) return problem(409, 'UNIT_ALREADY_LOCKED');
    const offered = dealFrom(found, { ...body, dealValue: Number(body.dealValue) || unit?.price }, DealStatus.NewLead, user, now);
    Object.assign(offered.summary, { unitId: unit?.id ?? null, unitCode: unit?.code ?? null, responseDueAtUtc: new Date(Date.now() + ANSWER_DAYS * 86_400_000).toISOString() });
    if (body.note) {
      offered.summary.lastNotePreview = String(body.note);
      offered.notes.push({ id: `dn-${Date.now()}`, authorUserId: user.userId, authorDisplayName: user.fullName, authorCompanyType: user.companyType, content: String(body.note), isInternal: false, createdAtUtc: now });
    }
    store.deals.unshift(offered);
    return json(offered, 201);
  }

  // GET /crm/deals
  if (path === '/crm/deals' && method === 'GET') {
    const search = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    const status = urlObj.searchParams.get('status');
    const items = allDeals
      .filter((d) => !status || d.status === Number(status))
      .filter(
        (d) =>
          !search ||
          d.dealReference.toLowerCase().includes(search) ||
          d.customerFullName.toLowerCase().includes(search) ||
          d.projectName.toLowerCase().includes(search),
      );
    return json(pageOf(items, urlObj, 50));
  }

  // GET /crm/deals/:id
  const dealMatch = /^\/crm\/deals\/([^/]+)$/.exec(path);
  if (dealMatch) {
    const found = store.deals.find((d) => d.summary.id === dealMatch[1]);
    if (!found || !isMine(found.summary)) return problem(404, 'DEAL_NOT_FOUND');
    if (method === 'PUT') {
      const unit = state.units.find((u) => u.id === body.unitId);
      const member = state.members.find((m) => m.userId === body.responsibleEmployeeUserId);
      Object.assign(found.summary, {
        dealValue: Number(body.dealValue ?? found.summary.dealValue),
        disclosedCommissionNote: (body.disclosedCommissionNote as string) ?? null,
        ...(unit && { unitId: unit.id, unitCode: unit.code }),
        ...(member && { responsibleEmployeeUserId: member.userId, responsibleEmployeeDisplayName: member.fullName }),
        lastActivityAtUtc: now,
      });
      return json(found.summary);
    }
    return json(redactDealForPersona(found, state.persona));
  }

  // A deal without a registered client.
  if (path === '/crm/deals' && method === 'POST') {
    const project = state.projects.find((p) => p.id === body.projectId);
    const unit = state.units.find((u) => u.id === body.unitId);
    const brokerage = state.companies.find((c) => c.id === body.brokerageTenantId);
    if (!project || !brokerage) return problem(400, 'VALIDATION_FAILED');
    const id = `deal-${Date.now().toString(36)}`;
    const reference = `DL-${now.slice(0, 10).replace(/-/g, '')}-${newCode()}`;
    const created: DealDetail = {
      summary: {
        id, dealReference: reference, leadId: null, leadReferenceCode: null, developerTenantId: user.companyId ?? '', developerName: state.profile.companyName, brokerageTenantId: brokerage.id, brokerageName: brokerage.name,
        brokerUserId: String(body.brokerUserId ?? ''), brokerDisplayName: brokerage.contactPersonName, projectId: project.id, projectName: project.name, unitId: unit?.id ?? null, unitCode: unit?.code ?? null,
        customerFullName: String(body.customerFullName), customerPhone: String(body.customerPhone), dealValue: Number(body.dealValue), currencyCode: 'EGP', disclosedCommissionNote: (body.disclosedCommissionNote as string) ?? null,
        status: (Number(body.initialStatus) || DealStatus.Accepted) as DealSummary['status'], statusReason: null, responsibleEmployeeUserId: user.userId, responsibleEmployeeDisplayName: user.fullName, reservedAtUtc: null, contractedAtUtc: null, closedAtUtc: null,
        lastNotePreview: null, lastActivityAtUtc: now, createdAtUtc: now, rowVersion: `dv-${Date.now()}`,
      },
      notes: [], history: [], documents: [],
    };
    store.deals.unshift(created);
    return json(created, 201);
  }

  const documentMatch = /^\/crm\/deals\/([^/]+)\/documents\/(?:prepare|([^/]+)\/confirm)$/.exec(path);
  if (documentMatch && method === 'POST') {
    const found = store.deals.find((d) => d.summary.id === documentMatch[1]);
    if (!found) return problem(404, 'DEAL_NOT_FOUND');
    if (documentMatch[2]) return json(found.documents.find((item) => item.id === documentMatch[2]));
    const documentId = `doc-${Date.now()}`;
    found.documents.unshift({
      id: documentId, fileName: String(body.fileName), contentType: String(body.contentType), sizeBytes: Number(body.sizeBytes), category: (Number(body.category) || 5) as DealDetail['documents'][number]['category'], isInternal: Boolean(body.isInternal),
      uploaderDisplayName: user.fullName, downloadUrl: pdfUrl(found.summary.dealReference), urlExpiresAtUtc: new Date(Date.now() + 900_000).toISOString(), createdAtUtc: now,
    });
    return json({ documentId, storageKey: documentId, uploadUrl: `/api/v1/upload/${documentId}`, method: 'PUT', expiresAtUtc: new Date(Date.now() + 900_000).toISOString(), requiredHeaders: {} });
  }

  // POST /crm/deals/:id/status (with atomic unit lock simulation!)
  const dealStatusMatch = /^\/crm\/deals\/([^/]+)\/status$/.exec(path);
  if (dealStatusMatch && method === 'POST') {
    const found = store.deals.find((d) => d.summary.id === dealStatusMatch[1]);
    if (!found) return problem(404, 'DEAL_NOT_FOUND');
    const target = Number(body.targetStatus) as DealSummary['status'];
    const linkedUnit = found.summary.unitId
      ? state.units.find((u) => u.id === found.summary.unitId)
      : undefined;
    if (linkedUnit) {
      if (target === DealStatus.Reserved && linkedUnit.status !== UnitStatus.Available) {
        return problem(409, 'UNIT_ALREADY_LOCKED');
      }
      if (target === DealStatus.Reserved) {
        linkedUnit.status = UnitStatus.Reserved;
        found.summary.reservedAtUtc = now;
      } else if (target === DealStatus.Sold) {
        linkedUnit.status = UnitStatus.Sold;
        found.summary.closedAtUtc = now;
      } else if (target === DealStatus.Contracted) {
        found.summary.contractedAtUtc = now;
      }
    }
    const prev = found.summary.status;
    const stops = target === DealStatus.Lost || target === DealStatus.Rejected;
    if (stops && linkedUnit?.status === UnitStatus.Reserved && (prev === DealStatus.Reserved || prev === DealStatus.Contracted)) linkedUnit.status = UnitStatus.Available;
    const client = store.leads.find((l) => l.summary.id === found.summary.leadId)?.summary;
    if (client && !client.convertedDealId && !stops && target !== DealStatus.UnderReview) {
      Object.assign(client, { status: LeadStatus.Converted, convertedDealId: found.summary.id, canBrokerEditCoreFields: false });
    }
    found.summary.responseDueAtUtc = null;
    found.summary.status = target;
    found.summary.statusReason = (body.reason as string) ?? null;
    found.summary.lastActivityAtUtc = now;
    found.summary.rowVersion = `dv-${Date.now()}`;
    found.history.unshift({
      id: `dh-${Date.now()}`,
      actorUserId: user.userId,
      actorDisplayName: user.fullName,
      actorCompanyType: user.companyType,
      eventType: 'STAGE_CHANGED',
      fromStatus: prev,
      toStatus: target,
      summary: 'مرحلة الصفقة اتغيرت',
      occurredAtUtc: now,
    });
    return json(found.summary);
  }

  // POST /crm/deals/:id/notes
  const dealNoteMatch = /^\/crm\/deals\/([^/]+)\/notes$/.exec(path);
  if (dealNoteMatch && method === 'POST') {
    const found = store.deals.find((d) => d.summary.id === dealNoteMatch[1]);
    if (!found) return problem(404, 'DEAL_NOT_FOUND');
    const isInternal = Boolean(body.isInternal);
    if (isBroker && isInternal) {
      return problem(403, 'INTERNAL_NOTES_DEVELOPER_ONLY');
    }
    const note: CrmNote = {
      id: `dn-${Date.now()}`,
      authorUserId: user.userId,
      authorDisplayName: user.fullName,
      authorCompanyType: user.companyType,
      content: String(body.content ?? ''),
      isInternal,
      createdAtUtc: now,
    };
    found.notes.unshift(note);
    if (!isInternal) found.summary.lastNotePreview = note.content.slice(0, 120);
    found.summary.lastActivityAtUtc = now;
    return json(note, 201);
  }

  // GET /crm/pipeline
  if (path === '/crm/pipeline' && method === 'GET') {
    const search = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    const ls = urlObj.searchParams.get('leadStatus');
    const ds = urlObj.searchParams.get('dealStatus');
    const leads = allLeads
      .filter((l) => (!ls ? l.status !== LeadStatus.Archived : l.status === Number(ls)))
      .filter(
        (l) =>
          !search ||
          l.referenceCode.toLowerCase().includes(search) ||
          l.customerFullName.toLowerCase().includes(search) ||
          l.projectName.toLowerCase().includes(search),
      );
    const deals = allDeals
      .filter((d) => !ds || d.status === Number(ds))
      .filter(
        (d) =>
          !search ||
          d.dealReference.toLowerCase().includes(search) ||
          d.customerFullName.toLowerCase().includes(search) ||
          d.projectName.toLowerCase().includes(search),
      );
    const live = allLeads.filter((l) => l.status !== LeadStatus.Archived);
    const payload: MyBusinessPipeline = {
      totalLeads: live.length,
      pendingLeads: live.filter((l) => l.status === LeadStatus.Pending || l.status === LeadStatus.UnderReview).length,
      acceptedLeads: live.filter((l) => l.status === LeadStatus.Accepted || l.status === LeadStatus.Converted).length,
      totalDeals: allDeals.length,
      activeDeals: allDeals.filter((d) => d.status !== DealStatus.Sold && d.status !== DealStatus.Lost && d.status !== DealStatus.Rejected).length,
      reservedOrContractedDeals: allDeals.filter((d) => d.status === DealStatus.Reserved || d.status === DealStatus.Contracted).length,
      soldDeals: allDeals.filter((d) => d.status === DealStatus.Sold).length,
      totalSoldValue: allDeals.filter((d) => d.status === DealStatus.Sold).reduce((sum, d) => sum + d.dealValue, 0),
      leads: pageOf(leads, urlObj, 50),
      deals: pageOf(deals, urlObj, 50),
    };
    return json(payload);
  }

  return null;
}

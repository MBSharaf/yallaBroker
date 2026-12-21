import {
  CompanyType,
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
} from '@yallabroker/core';
import { DEMO_USERS, type DemoState } from './demoData';

const json = (data: unknown, status = 200) =>
  new Response(data === undefined ? null : JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const problem = (status: number, errorCode: string, detail: string) =>
  json({ status, title: errorCode, detail, errorCode, correlationId: 'demo-crm' }, status);

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

interface DemoCrmStore {
  leads: LeadDetail[];
  deals: DealDetail[];
}

function createInitialCrmStore(): DemoCrmStore {
  const lead1: LeadDetail = {
    summary: {
      id: 'lead-demo-1',
      referenceCode: 'CIL-20261221-8F4C12',
      developerTenantId: 'c-palm-crest',
      developerName: 'Palm Crest Developments',
      brokerageTenantId: 'c-nile-horizon',
      brokerageName: 'Nile Horizon Properties',
      brokerUserId: 'u-brk-owner',
      brokerDisplayName: 'Salma Mansour',
      projectId: 'p-palm-crest',
      projectName: 'Palm Crest East',
      unitId: 'u-1',
      unitCode: 'PC-A101',
      customerFullName: 'Sherif El-Masry',
      customerPhone: '+201001239876',
      customerEmail: 'sherif.m@example.eg',
      customerBudget: 8_200_000,
      currencyCode: 'EGP',
      leadSource: 'Broker Network',
      submittedAtUtc: ago(18),
      status: LeadStatus.Pending,
      canBrokerEditCoreFields: true,
      rejectionReason: null,
      updateRequestMessage: null,
      assignedEmployeeUserId: 'u-sales-dir',
      assignedEmployeeDisplayName: 'Tarek Nabil',
      convertedDealId: null,
      lastNotePreview: 'Client prefers Lagoon view and 8-year installments.',
      lastActivityAtUtc: ago(5),
      rowVersion: 'lv1',
    },
    notes: [
      {
        id: 'ln-1',
        authorUserId: 'u-brk-owner',
        authorDisplayName: 'Salma Mansour',
        authorCompanyType: CompanyType.Brokerage,
        content: 'Client prefers Lagoon view and 8-year installments. Ready for Friday site visit.',
        isInternal: false,
        createdAtUtc: ago(18),
      },
      {
        id: 'ln-2',
        authorUserId: 'u-dev-owner',
        authorDisplayName: 'Karim El-Masry',
        authorCompanyType: CompanyType.Developer,
        content: 'INTERNAL ONLY: Can approve up to 4% cash-down discount if signed before month-end.',
        isInternal: true,
        createdAtUtc: ago(5),
      },
    ],
    history: [
      {
        id: 'lh-1',
        actorUserId: 'u-brk-owner',
        actorDisplayName: 'Salma Mansour',
        actorCompanyType: CompanyType.Brokerage,
        eventType: 'LEAD_REGISTERED',
        fromStatus: null,
        toStatus: LeadStatus.Pending,
        summary: 'Registered client (CIL-20261221-8F4C12) with immutable timestamp receipt.',
        occurredAtUtc: ago(18),
      },
    ],
  };

  const lead2: LeadDetail = {
    summary: {
      id: 'lead-demo-2',
      referenceCode: 'CIL-20261219-4A9E01',
      developerTenantId: 'c-palm-crest',
      developerName: 'Palm Crest Developments',
      brokerageTenantId: 'c-nile-horizon',
      brokerageName: 'Nile Horizon Properties',
      brokerUserId: 'u-brk-owner',
      brokerDisplayName: 'Salma Mansour',
      projectId: 'p-palm-crest',
      projectName: 'Palm Crest East',
      unitId: 'u-2',
      unitCode: 'PC-B204',
      customerFullName: 'Nadia Abdelrahman',
      customerPhone: '+201095544332',
      customerEmail: 'nadia.a@example.eg',
      customerBudget: 11_500_000,
      currencyCode: 'EGP',
      leadSource: 'VIP Early Access',
      submittedAtUtc: ago(44),
      status: LeadStatus.Converted,
      canBrokerEditCoreFields: false,
      rejectionReason: null,
      updateRequestMessage: null,
      assignedEmployeeUserId: 'u-sales-dir',
      assignedEmployeeDisplayName: 'Tarek Nabil',
      convertedDealId: 'deal-demo-1',
      lastNotePreview: 'Accepted and converted to negotiation deal.',
      lastActivityAtUtc: ago(12),
      rowVersion: 'lv2',
    },
    notes: [
      {
        id: 'ln-3',
        authorUserId: 'u-dev-owner',
        authorDisplayName: 'Karim El-Masry',
        authorCompanyType: CompanyType.Developer,
        content: 'Verified registration — welcome to move forward to unit reservation.',
        isInternal: false,
        createdAtUtc: ago(30),
      },
    ],
    history: [
      {
        id: 'lh-2',
        actorUserId: 'u-brk-owner',
        actorDisplayName: 'Salma Mansour',
        actorCompanyType: CompanyType.Brokerage,
        eventType: 'LEAD_REGISTERED',
        fromStatus: null,
        toStatus: LeadStatus.Pending,
        summary: 'Registered client (CIL-20261219-4A9E01).',
        occurredAtUtc: ago(44),
      },
      {
        id: 'lh-3',
        actorUserId: 'u-dev-owner',
        actorDisplayName: 'Karim El-Masry',
        actorCompanyType: CompanyType.Developer,
        eventType: 'LEAD_CONVERTED',
        fromStatus: LeadStatus.Accepted,
        toStatus: LeadStatus.Converted,
        summary: 'Converted to Deal DL-20261220-77C019.',
        occurredAtUtc: ago(12),
      },
    ],
  };

  const deal1: DealDetail = {
    summary: {
      id: 'deal-demo-1',
      dealReference: 'DL-20261220-77C019',
      leadId: 'lead-demo-2',
      leadReferenceCode: 'CIL-20261219-4A9E01',
      developerTenantId: 'c-palm-crest',
      developerName: 'Palm Crest Developments',
      brokerageTenantId: 'c-nile-horizon',
      brokerageName: 'Nile Horizon Properties',
      brokerUserId: 'u-brk-owner',
      brokerDisplayName: 'Salma Mansour',
      projectId: 'p-palm-crest',
      projectName: 'Palm Crest East',
      unitId: 'u-2',
      unitCode: 'PC-B204',
      customerFullName: 'Nadia Abdelrahman',
      customerPhone: '+201095544332',
      dealValue: 11_400_000,
      currencyCode: 'EGP',
      disclosedCommissionNote: 'Standard Brokerage Agreement',
      status: DealStatus.Negotiation,
      statusReason: null,
      responsibleEmployeeUserId: 'u-sales-dir',
      responsibleEmployeeDisplayName: 'Tarek Nabil',
      reservedAtUtc: null,
      contractedAtUtc: null,
      closedAtUtc: null,
      lastNotePreview: 'Preparing final reservation cheque for unit PC-B204.',
      lastActivityAtUtc: ago(6),
      createdAtUtc: ago(12),
      rowVersion: 'dv1',
    },
    notes: [
      {
        id: 'dn-1',
        authorUserId: 'u-brk-owner',
        authorDisplayName: 'Salma Mansour',
        authorCompanyType: CompanyType.Brokerage,
        content: 'Preparing final reservation cheque for unit PC-B204.',
        isInternal: false,
        createdAtUtc: ago(6),
      },
      {
        id: 'dn-2',
        authorUserId: 'u-dev-owner',
        authorDisplayName: 'Karim El-Masry',
        authorCompanyType: CompanyType.Developer,
        content: 'INTERNAL FINANCE NOTE: Check cheque clearance before contract handover.',
        isInternal: true,
        createdAtUtc: ago(4),
      },
    ],
    history: [
      {
        id: 'dh-1',
        actorUserId: 'u-dev-owner',
        actorDisplayName: 'Karim El-Masry',
        actorCompanyType: CompanyType.Developer,
        eventType: 'DEAL_CREATED',
        fromStatus: null,
        toStatus: DealStatus.Accepted,
        summary: 'Deal DL-20261220-77C019 created from CIL-20261219-4A9E01.',
        occurredAtUtc: ago(12),
      },
      {
        id: 'dh-2',
        actorUserId: 'u-dev-owner',
        actorDisplayName: 'Karim El-Masry',
        actorCompanyType: CompanyType.Developer,
        eventType: 'STAGE_CHANGED',
        fromStatus: DealStatus.Accepted,
        toStatus: DealStatus.Negotiation,
        summary: 'Stage updated: Accepted -> Negotiation.',
        occurredAtUtc: ago(6),
      },
    ],
    documents: [
      {
        id: 'ddoc-1',
        fileName: 'Reservation-Form-PC-B204.pdf',
        contentType: 'application/pdf',
        sizeBytes: 342_000,
        category: 1,
        isInternal: false,
        uploaderDisplayName: 'Karim El-Masry',
        downloadUrl: '#demo-reservation-form',
        urlExpiresAtUtc: new Date(Date.now() + 900_000).toISOString(),
        createdAtUtc: ago(6),
      },
    ],
  };

  return { leads: [lead1, lead2], deals: [deal1] };
}

let store: DemoCrmStore = createInitialCrmStore();

export function resetDemoCrm() {
  store = createInitialCrmStore();
}

export function getDemoCrmMetrics() {
  const leads = store.leads.map((l) => l.summary).filter((l) => l.status !== LeadStatus.Archived);
  const deals = store.deals.map((d) => d.summary);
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

function pageOf<T>(items: T[]) {
  return { items, page: 1, pageSize: 50, totalCount: items.length, hasNextPage: false };
}

function redactLeadForPersona(detail: LeadDetail, persona: DemoState['persona']): LeadDetail {
  if (persona !== 'brokerage') return detail;
  return { ...detail, notes: detail.notes.filter((n) => !n.isInternal) };
}

function redactDealForPersona(detail: DealDetail, persona: DemoState['persona']): DealDetail {
  if (persona !== 'brokerage') return detail;
  return {
    ...detail,
    notes: detail.notes.filter((n) => !n.isInternal),
    documents: detail.documents.filter((d) => !d.isInternal),
  };
}

export function handleDemoCrm(
  method: string,
  path: string,
  urlObj: URL,
  state: DemoState,
  body: Record<string, unknown>,
): Response | null {
  const now = new Date().toISOString();
  const user = DEMO_USERS[state.persona];
  const isBroker = state.persona === 'brokerage';

  // POST /crm/leads -> Certified CIL Receipt
  if (path === '/crm/leads' && method === 'POST') {
    const project = state.projects.find((p) => p.id === body.projectId) ?? state.projects[0];
    const unit = body.unitId ? state.units.find((u) => u.id === body.unitId) : undefined;
    const id = `lead-demo-${Date.now().toString(36)}`;
    const ref = `CIL-${now.slice(0, 10).replace(/-/g, '')}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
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
      leadSource: String(body.leadSource ?? 'Broker Network'),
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
          summary: `Registered client (${ref}) with immutable timestamp receipt.`,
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
    };
    return json(receipt, 201);
  }

  // GET /crm/leads
  if (path === '/crm/leads' && method === 'GET') {
    const search = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    const status = urlObj.searchParams.get('status');
    const items = store.leads
      .map((l) => l.summary)
      .filter((l) => (!status ? l.status !== LeadStatus.Archived : l.status === Number(status)))
      .filter(
        (l) =>
          !search ||
          l.referenceCode.toLowerCase().includes(search) ||
          l.customerFullName.toLowerCase().includes(search) ||
          l.projectName.toLowerCase().includes(search) ||
          l.brokerageName.toLowerCase().includes(search),
      );
    return json(pageOf(items));
  }

  // GET /crm/leads/:id
  const leadMatch = /^\/crm\/leads\/([^/]+)$/.exec(path);
  if (leadMatch) {
    const found = store.leads.find((l) => l.summary.id === leadMatch[1]);
    if (!found) return problem(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    if (method === 'GET') return json(redactLeadForPersona(found, state.persona));
    if (method === 'DELETE') {
      found.summary.status = LeadStatus.Archived;
      return new Response(null, { status: 204 });
    }
  }

  // PUT /crm/leads/:id/broker-update
  const brokerUpdateMatch = /^\/crm\/leads\/([^/]+)\/broker-update$/.exec(path);
  if (brokerUpdateMatch && method === 'PUT') {
    const found = store.leads.find((l) => l.summary.id === brokerUpdateMatch[1]);
    if (!found) return problem(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    if (!found.summary.canBrokerEditCoreFields) {
      return problem(409, 'LEAD_CORE_LOCKED', 'Core client fields are locked after developer decision.');
    }
    found.summary.customerFullName = String(body.customerFullName ?? found.summary.customerFullName);
    found.summary.customerPhone = String(body.customerPhone ?? found.summary.customerPhone);
    found.summary.lastActivityAtUtc = now;
    return json(found.summary);
  }

  // POST /crm/leads/:id/review
  const reviewMatch = /^\/crm\/leads\/([^/]+)\/review$/.exec(path);
  if (reviewMatch && method === 'POST') {
    const found = store.leads.find((l) => l.summary.id === reviewMatch[1]);
    if (!found) return problem(404, 'LEAD_NOT_FOUND', 'Lead not found.');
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
    found.summary.lastActivityAtUtc = now;
    found.history.unshift({
      id: `lh-${Date.now()}`,
      actorUserId: user.userId,
      actorDisplayName: user.fullName,
      actorCompanyType: user.companyType,
      eventType: 'LEAD_REVIEWED',
      fromStatus: prev,
      toStatus: found.summary.status,
      summary: reason ? `Decision updated: ${reason}` : 'Developer updated lead status.',
      occurredAtUtc: now,
    });
    return json(found.summary);
  }

  // POST /crm/leads/:id/assign
  const assignMatch = /^\/crm\/leads\/([^/]+)\/assign$/.exec(path);
  if (assignMatch && method === 'POST') {
    const found = store.leads.find((l) => l.summary.id === assignMatch[1]);
    if (!found) return problem(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    const member = state.members.find((m) => m.userId === body.employeeUserId);
    found.summary.assignedEmployeeUserId = String(body.employeeUserId ?? '');
    found.summary.assignedEmployeeDisplayName = member?.fullName ?? 'Sales Officer';
    found.summary.lastActivityAtUtc = now;
    return json(found.summary);
  }

  // POST /crm/leads/:id/notes
  const leadNoteMatch = /^\/crm\/leads\/([^/]+)\/notes$/.exec(path);
  if (leadNoteMatch && method === 'POST') {
    const found = store.leads.find((l) => l.summary.id === leadNoteMatch[1]);
    if (!found) return problem(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    const isInternal = Boolean(body.isInternal);
    if (isBroker && isInternal) {
      return problem(403, 'INTERNAL_NOTES_DEVELOPER_ONLY', 'Internal notes are developer-only.');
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
    if (!found) return problem(404, 'LEAD_NOT_FOUND', 'Lead not found.');
    if (found.summary.convertedDealId) return problem(409, 'LEAD_ALREADY_CONVERTED', 'Already converted.');
    const dealId = `deal-demo-${Date.now().toString(36)}`;
    const dealRef = `DL-${now.slice(0, 10).replace(/-/g, '')}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
    const dealSummary: DealSummary = {
      id: dealId,
      dealReference: dealRef,
      leadId: found.summary.id,
      leadReferenceCode: found.summary.referenceCode,
      developerTenantId: found.summary.developerTenantId,
      developerName: found.summary.developerName,
      brokerageTenantId: found.summary.brokerageTenantId,
      brokerageName: found.summary.brokerageName,
      brokerUserId: found.summary.brokerUserId,
      brokerDisplayName: found.summary.brokerDisplayName,
      projectId: found.summary.projectId,
      projectName: found.summary.projectName,
      unitId: found.summary.unitId,
      unitCode: found.summary.unitCode,
      customerFullName: found.summary.customerFullName,
      customerPhone: found.summary.customerPhone,
      dealValue: Number(body.dealValue ?? found.summary.customerBudget ?? 0),
      currencyCode: String(body.currencyCode ?? 'EGP'),
      disclosedCommissionNote: (body.disclosedCommissionNote as string) ?? null,
      status: DealStatus.Accepted,
      statusReason: null,
      responsibleEmployeeUserId: found.summary.assignedEmployeeUserId,
      responsibleEmployeeDisplayName: found.summary.assignedEmployeeDisplayName,
      reservedAtUtc: null,
      contractedAtUtc: null,
      closedAtUtc: null,
      lastNotePreview: null,
      lastActivityAtUtc: now,
      createdAtUtc: now,
      rowVersion: `dv-${Date.now()}`,
    };
    found.summary.status = LeadStatus.Converted;
    found.summary.canBrokerEditCoreFields = false;
    found.summary.convertedDealId = dealId;
    const createdDeal: DealDetail = {
      summary: dealSummary,
      notes: [],
      history: [
        {
          id: `dh-${Date.now()}`,
          actorUserId: user.userId,
          actorDisplayName: user.fullName,
          actorCompanyType: user.companyType,
          eventType: 'DEAL_CREATED',
          fromStatus: null,
          toStatus: DealStatus.Accepted,
          summary: `Deal ${dealRef} created from ${found.summary.referenceCode}.`,
          occurredAtUtc: now,
        },
      ],
      documents: [],
    };
    store.deals.unshift(createdDeal);
    return json(createdDeal, 201);
  }

  // GET /crm/deals
  if (path === '/crm/deals' && method === 'GET') {
    const search = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    const status = urlObj.searchParams.get('status');
    const items = store.deals
      .map((d) => d.summary)
      .filter((d) => !status || d.status === Number(status))
      .filter(
        (d) =>
          !search ||
          d.dealReference.toLowerCase().includes(search) ||
          d.customerFullName.toLowerCase().includes(search) ||
          d.projectName.toLowerCase().includes(search),
      );
    return json(pageOf(items));
  }

  // GET /crm/deals/:id
  const dealMatch = /^\/crm\/deals\/([^/]+)$/.exec(path);
  if (dealMatch && method === 'GET') {
    const found = store.deals.find((d) => d.summary.id === dealMatch[1]);
    if (!found) return problem(404, 'DEAL_NOT_FOUND', 'Deal not found.');
    return json(redactDealForPersona(found, state.persona));
  }

  // POST /crm/deals/:id/status (with atomic unit lock simulation!)
  const dealStatusMatch = /^\/crm\/deals\/([^/]+)\/status$/.exec(path);
  if (dealStatusMatch && method === 'POST') {
    const found = store.deals.find((d) => d.summary.id === dealStatusMatch[1]);
    if (!found) return problem(404, 'DEAL_NOT_FOUND', 'Deal not found.');
    const target = Number(body.targetStatus) as DealSummary['status'];
    const linkedUnit = found.summary.unitId
      ? state.units.find((u) => u.id === found.summary.unitId)
      : undefined;
    if (linkedUnit) {
      if (target === DealStatus.Reserved && linkedUnit.status !== UnitStatus.Available) {
        return problem(409, 'UNIT_ALREADY_LOCKED', 'This unit is already reserved or sold.');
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
      summary: `Stage changed to status #${target}.`,
      occurredAtUtc: now,
    });
    return json(found.summary);
  }

  // POST /crm/deals/:id/notes
  const dealNoteMatch = /^\/crm\/deals\/([^/]+)\/notes$/.exec(path);
  if (dealNoteMatch && method === 'POST') {
    const found = store.deals.find((d) => d.summary.id === dealNoteMatch[1]);
    if (!found) return problem(404, 'DEAL_NOT_FOUND', 'Deal not found.');
    const isInternal = Boolean(body.isInternal);
    if (isBroker && isInternal) {
      return problem(403, 'INTERNAL_NOTES_DEVELOPER_ONLY', 'Internal notes are developer-only.');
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
    const leads = store.leads
      .map((l) => l.summary)
      .filter((l) => (!ls ? l.status !== LeadStatus.Archived : l.status === Number(ls)))
      .filter(
        (l) =>
          !search ||
          l.referenceCode.toLowerCase().includes(search) ||
          l.customerFullName.toLowerCase().includes(search) ||
          l.projectName.toLowerCase().includes(search),
      );
    const deals = store.deals
      .map((d) => d.summary)
      .filter((d) => !ds || d.status === Number(ds))
      .filter(
        (d) =>
          !search ||
          d.dealReference.toLowerCase().includes(search) ||
          d.customerFullName.toLowerCase().includes(search) ||
          d.projectName.toLowerCase().includes(search),
      );
    const allLeads = store.leads.map((l) => l.summary).filter((l) => l.status !== LeadStatus.Archived);
    const allDeals = store.deals.map((d) => d.summary);
    const payload: MyBusinessPipeline = {
      totalLeads: allLeads.length,
      pendingLeads: allLeads.filter((l) => l.status === LeadStatus.Pending || l.status === LeadStatus.UnderReview).length,
      acceptedLeads: allLeads.filter((l) => l.status === LeadStatus.Accepted || l.status === LeadStatus.Converted).length,
      totalDeals: allDeals.length,
      activeDeals: allDeals.filter((d) => d.status !== DealStatus.Sold && d.status !== DealStatus.Lost && d.status !== DealStatus.Rejected).length,
      reservedOrContractedDeals: allDeals.filter((d) => d.status === DealStatus.Reserved || d.status === DealStatus.Contracted).length,
      soldDeals: allDeals.filter((d) => d.status === DealStatus.Sold).length,
      totalSoldValue: allDeals.filter((d) => d.status === DealStatus.Sold).reduce((sum, d) => sum + d.dealValue, 0),
      leads: pageOf(leads),
      deals: pageOf(deals),
    };
    return json(payload);
  }

  return null;
}

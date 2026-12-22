import {
  CommissionCalculationType,
  CommissionRuleScope,
  CommissionStatus,
  type CommissionCalculationPreview,
  type CommissionCalculationTypeValue,
  type CommissionOverviewSummary,
  type CommissionPaymentMethodValue,
  type CommissionPlanDetail,
  type CommissionRecordDetail,
  type CommissionRuleScopeValue,
} from '@yallabroker/core';
import { SAMPLE_USERS, type SampleState } from './data';
import { done, json, problem } from './respond';
import { crmDeals } from './crm';
import { ago, BROKERAGES, seedCommissions } from './seed';

const ahead = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

interface SampleCommissionsStore {
  plans: CommissionPlanDetail[];
  records: CommissionRecordDetail[];
}

function createInitialStore(): SampleCommissionsStore {
  const plan1: CommissionPlanDetail = {
    plan: {
      id: 'plan-1',
      name: 'عمولات بالم كريست 2026',
      description: 'نسبة أساسية، ونسبة أعلى لشركاء VIP، وزيادة لآخر السنة.',
      projectId: 'p-palm-crest',
      projectName: 'Palm Crest East',
      currencyCode: 'EGP',
      eligibilityTerms: 'تستحق بعد دفع المقدم وتوقيع العقد.',
      effectiveFromUtc: ago(720),
      effectiveToUtc: ahead(180),
      isActive: true,
      rulesCount: 3,
      createdAtUtc: ago(720),
      rowVersion: 'cpv1',
    },
    rules: [
      {
        id: 'rule-1',
        commissionPlanId: 'plan-1',
        name: 'النسبة الأساسية',
        scopeType: CommissionRuleScope.Project,
        projectId: 'p-palm-crest',
        projectName: 'Palm Crest East',
        brokerageTenantId: null,
        brokerageName: null,
        unitType: null,
        unitId: null,
        unitCode: null,
        minDealValue: null,
        maxDealValue: null,
        calculationType: CommissionCalculationType.Percentage,
        ratePercent: 2.5,
        fixedAmount: null,
        isTemporaryOffer: false,
        bonusRatePercent: null,
        bonusFixedAmount: null,
        offerStartsAtUtc: null,
        offerEndsAtUtc: null,
        priority: 10,
        isActive: true,
      },
      {
        id: 'rule-2',
        commissionPlanId: 'plan-1',
        name: 'نسبة شركاء VIP',
        scopeType: CommissionRuleScope.BrokerageCompany,
        projectId: 'p-palm-crest',
        projectName: 'Palm Crest East',
        brokerageTenantId: 'c-nile-horizon',
        brokerageName: 'Nile Horizon Properties',
        unitType: null,
        unitId: null,
        unitCode: null,
        minDealValue: null,
        maxDealValue: null,
        calculationType: CommissionCalculationType.Percentage,
        ratePercent: 3.0,
        fixedAmount: null,
        isTemporaryOffer: false,
        bonusRatePercent: null,
        bonusFixedAmount: null,
        offerStartsAtUtc: null,
        offerEndsAtUtc: null,
        priority: 20,
        isActive: true,
      },
      {
        id: 'rule-3',
        commissionPlanId: 'plan-1',
        name: 'زيادة ديسمبر (+0.5%)',
        scopeType: CommissionRuleScope.Project,
        projectId: 'p-palm-crest',
        projectName: 'Palm Crest East',
        brokerageTenantId: null,
        brokerageName: null,
        unitType: null,
        unitId: null,
        unitCode: null,
        minDealValue: null,
        maxDealValue: null,
        calculationType: CommissionCalculationType.Percentage,
        ratePercent: null,
        fixedAmount: null,
        isTemporaryOffer: true,
        bonusRatePercent: 0.5,
        bonusFixedAmount: null,
        offerStartsAtUtc: ago(72),
        offerEndsAtUtc: ahead(14),
        priority: 30,
        isActive: true,
      },
    ],
  };

  return { plans: [plan1], records: [] };
}

const store: SampleCommissionsStore = createInitialStore();

/** The commissions of the deals that are already closed. Call it after the deals exist. */
export function startSampleCommissions() {
  store.records = seedCommissions(crmDeals().map((summary) => ({ summary, notes: [], history: [], documents: [] })));
}

export const commissionRecords = () => store.records.map((record) => record.summary);

function redactRecordForPersona(rec: CommissionRecordDetail, persona: SampleState['persona']): CommissionRecordDetail {
  if (persona === 'developer') return rec;
  return {
    summary: { ...rec.summary, appliedPlanName: null, internalFinanceNotes: null },
    payments: rec.payments.map((p) => ({ ...p, internalFinanceNote: null })),
    history: rec.history.filter((h) => !h.isInternalOnly),
  };
}

export function handleSampleCommissions(
  method: string,
  path: string,
  urlObj: URL,
  state: SampleState,
  body: Record<string, unknown>,
): Response | null {
  const now = new Date().toISOString();
  const user = SAMPLE_USERS[state.persona];
  const isDev = state.persona === 'developer';
  const isAdmin = state.persona === 'admin';
  const isVisible = ({ summary }: CommissionRecordDetail) => isDev || (summary.isDisclosedToBrokerage && summary.brokerageTenantId === user.companyId);

  // The platform team never sees commissions.
  if (isAdmin) {
    return problem(403, 'ACCESS_FORBIDDEN');
  }

  // Plans & Rules (Developer-only)
  if (path.startsWith('/commissions/plans') || path.startsWith('/commissions/rules') || path === '/commissions/preview') {
    if (!isDev) {
      return problem(403, 'DEVELOPER_ONLY');
    }

    if (path === '/commissions/plans' && method === 'GET') {
      return json(store.plans.map((p) => ({ ...p.plan, rulesCount: p.rules.length })));
    }
    if (path === '/commissions/plans' && method === 'POST') {
      const id = `plan-${Date.now().toString(36)}`;
      const project = state.projects.find((p) => p.id === body.projectId);
      const planDetail: CommissionPlanDetail = {
        plan: {
          id,
          name: String(body.name ?? 'خطة جديدة'),
          description: (body.description as string) ?? null,
          projectId: project?.id ?? null,
          projectName: project?.name ?? null,
          currencyCode: String(body.currencyCode ?? 'EGP'),
          eligibilityTerms: (body.eligibilityTerms as string) ?? null,
          effectiveFromUtc: null,
          effectiveToUtc: null,
          isActive: true,
          rulesCount: 0,
          createdAtUtc: now,
          rowVersion: `cpv-${Date.now()}`,
        },
        rules: [],
      };
      store.plans.unshift(planDetail);
      return json(planDetail.plan, 201);
    }

    const planMatch = /^\/commissions\/plans\/([^/]+)$/.exec(path);
    if (planMatch) {
      const idx = store.plans.findIndex((p) => p.plan.id === planMatch[1]);
      if (idx < 0) return problem(404, 'COMMISSION_PLAN_NOT_FOUND');
      if (method === 'GET') {
        const found = store.plans[idx];
        return found ? json({ plan: { ...found.plan, rulesCount: found.rules.length }, rules: found.rules }) : problem(404, 'COMMISSION_PLAN_NOT_FOUND');
      }
      if (method === 'DELETE') {
        store.plans.splice(idx, 1);
        return done();
      }
    }

    const addRuleMatch = /^\/commissions\/plans\/([^/]+)\/rules$/.exec(path);
    if (addRuleMatch && method === 'POST') {
      const found = store.plans.find((p) => p.plan.id === addRuleMatch[1]);
      if (!found) return problem(404, 'COMMISSION_PLAN_NOT_FOUND');
      const rule = {
        id: `rule-${Date.now().toString(36)}`,
        commissionPlanId: found.plan.id,
        name: String(body.name ?? 'Rule'),
        scopeType: Number(body.scopeType ?? CommissionRuleScope.Project) as CommissionRuleScopeValue,
        projectId: found.plan.projectId,
        projectName: found.plan.projectName,
        brokerageTenantId: (body.brokerageTenantId as string) ?? null,
        brokerageName: null,
        unitType: (body.unitType as number) ?? null,
        unitId: null,
        unitCode: null,
        minDealValue: null,
        maxDealValue: null,
        calculationType: Number(body.calculationType ?? CommissionCalculationType.Percentage) as CommissionCalculationTypeValue,
        ratePercent: typeof body.ratePercent === 'number' ? body.ratePercent : null,
        fixedAmount: typeof body.fixedAmount === 'number' ? body.fixedAmount : null,
        isTemporaryOffer: Boolean(body.isTemporaryOffer),
        bonusRatePercent: typeof body.bonusRatePercent === 'number' ? body.bonusRatePercent : null,
        bonusFixedAmount: typeof body.bonusFixedAmount === 'number' ? body.bonusFixedAmount : null,
        offerStartsAtUtc: null,
        offerEndsAtUtc: null,
        priority: Number(body.priority ?? 10),
        isActive: true,
      };
      found.rules.unshift(rule);
      found.plan.rulesCount = found.rules.length;
      return json(rule, 201);
    }

    const delRuleMatch = /^\/commissions\/rules\/([^/]+)$/.exec(path);
    if (delRuleMatch && method === 'DELETE') {
      for (const p of store.plans) {
        p.rules = p.rules.filter((r) => r.id !== delRuleMatch[1]);
        p.plan.rulesCount = p.rules.length;
      }
      return done();
    }

    if (path === '/commissions/preview' && method === 'POST') {
      const dealValue = 11_400_000;
      const base = Math.round(dealValue * 0.03 * 100) / 100;
      const bonus = Math.round(dealValue * 0.005 * 100) / 100;
      const preview: CommissionCalculationPreview = {
        dealId: String(body.dealId ?? 'deal-1'),
        dealReference: 'DL-20261220-77C019',
        projectName: 'Palm Crest East',
        unitCode: 'PC-B204',
        brokerageName: 'Nile Horizon Properties',
        dealValue,
        currencyCode: 'EGP',
        matchedPlanId: 'plan-1',
        matchedPlanName: 'عمولات بالم كريست 2026',
        matchedBaseRuleId: 'rule-2',
        matchedOfferRuleId: 'rule-3',
        calculationType: CommissionCalculationType.Percentage,
        appliedRatePercent: 3.0,
        baseCommissionAmount: base,
        bonusAmount: bonus,
        totalCommissionAmount: base + bonus,
        temporaryOfferApplied: true,
        ruleSummary: 'نسبة شركاء VIP (3%) + زيادة ديسمبر',
      };
      return json(preview);
    }
  }

  // Summary
  if (path === '/commissions/summary' && method === 'GET') {
    const visible = store.records
      .filter(isVisible)
      .map((r) => r.summary);
    const active = visible.filter((r) => r.status !== CommissionStatus.Cancelled);
    const sum: CommissionOverviewSummary = {
      totalRecords: visible.length,
      pendingCount: visible.filter((r) => r.status === CommissionStatus.Pending).length,
      eligibleCount: visible.filter((r) => r.status === CommissionStatus.Eligible).length,
      approvedCount: visible.filter((r) => r.status === CommissionStatus.Approved).length,
      partiallyPaidCount: visible.filter((r) => r.status === CommissionStatus.PartiallyPaid).length,
      paidCount: visible.filter((r) => r.status === CommissionStatus.Paid).length,
      cancelledCount: visible.filter((r) => r.status === CommissionStatus.Cancelled).length,
      totalCommissionAmount: active.reduce((s, r) => s + r.totalCommissionAmount, 0),
      totalPaidAmount: active.reduce((s, r) => s + r.paidAmount, 0),
      totalRemainingAmount: active.reduce((s, r) => s + r.remainingAmount, 0),
      currencyCode: 'EGP',
    };
    return json(sum);
  }

  // List Records
  if (path === '/commissions/records' && method === 'GET') {
    const search = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    const status = urlObj.searchParams.get('status');
    const items = store.records
      .filter(isVisible)
      .map((r) => redactRecordForPersona(r, state.persona).summary)
      .filter((r) => !status || r.status === Number(status))
      .filter(
        (r) =>
          !search ||
          r.referenceCode.toLowerCase().includes(search) ||
          r.dealReference.toLowerCase().includes(search) ||
          r.projectName.toLowerCase().includes(search) ||
          r.brokerageName.toLowerCase().includes(search),
      );
    return json({ items, page: 1, pageSize: 50, totalCount: items.length, hasNextPage: false });
  }

  // Create Record (Developer Only)
  if (path === '/commissions/records' && method === 'POST') {
    if (!isDev) return problem(403, 'DEVELOPER_ONLY');
    const id = `com-${Date.now().toString(36)}`;
    const ref = `COM-${now.slice(0, 10).replace(/-/g, '')}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
    const deal = crmDeals().find((item) => item.id === body.dealId);
    if (!deal) return problem(404, 'DEAL_NOT_FOUND');
    if (store.records.some((record) => record.summary.dealId === deal.id && record.summary.status !== CommissionStatus.Cancelled)) return problem(409, 'COMMISSION_ALREADY_EXISTS_FOR_DEAL');
    const rate = deal.brokerageTenantId === BROKERAGES.nile.id ? 3 : 2.5;
    const total = Math.round((deal.dealValue * rate) / 100);
    const created: CommissionRecordDetail = {
      summary: {
        id,
        referenceCode: ref,
        dealId: deal.id,
        dealReference: deal.dealReference,
        developerTenantId: deal.developerTenantId,
        developerName: deal.developerName,
        brokerageTenantId: deal.brokerageTenantId,
        brokerageName: deal.brokerageName,
        brokerUserId: deal.brokerUserId,
        brokerDisplayName: deal.brokerDisplayName,
        projectId: deal.projectId,
        projectName: deal.projectName,
        unitId: deal.unitId,
        unitCode: deal.unitCode,
        appliedPlanName: 'عمولات بالم كريست 2026',
        appliedRuleSummary: rate === 3 ? 'نسبة شركاء VIP (3%)' : 'النسبة الأساسية (2.5%)',
        dealValue: deal.dealValue,
        calculationType: CommissionCalculationType.Percentage,
        appliedRatePercent: rate,
        baseCommissionAmount: total,
        bonusAmount: 0,
        totalCommissionAmount: total,
        paidAmount: 0,
        remainingAmount: total,
        currencyCode: 'EGP',
        status: CommissionStatus.Pending,
        isDisclosedToBrokerage: body.isDisclosedToBrokerage !== false,
        eligibilityNotes: (body.eligibilityNotes as string) ?? null,
        internalFinanceNotes: (body.internalFinanceNotes as string) ?? null,
        cancellationReason: null,
        eligibleAtUtc: null,
        approvedAtUtc: null,
        paidInFullAtUtc: null,
        createdAtUtc: now,
        rowVersion: `crv-${Date.now()}`,
      },
      payments: [],
      history: [
        {
          id: `ch-${Date.now()}`,
          actorDisplayName: user.fullName,
          eventType: 'COMMISSION_CREATED',
          fromStatus: null,
          toStatus: CommissionStatus.Pending,
          previousAmount: null,
          newAmount: total,
          summary: `العمولة ${ref} اتسجلت`,
          isInternalOnly: body.isDisclosedToBrokerage === false,
          occurredAtUtc: now,
        },
      ],
    };
    store.records.unshift(created);
    return json(created, 201);
  }

  // Record Detail
  const recMatch = /^\/commissions\/records\/([^/]+)$/.exec(path);
  if (recMatch && method === 'GET') {
    const found = store.records.find((r) => r.summary.id === recMatch[1]);
    if (!found || (!isDev && !found.summary.isDisclosedToBrokerage)) {
      return problem(404, 'COMMISSION_RECORD_NOT_FOUND');
    }
    return json(redactRecordForPersona(found, state.persona));
  }

  // Status Transition (Developer Only)
  const statusMatch = /^\/commissions\/records\/([^/]+)\/status$/.exec(path);
  if (statusMatch && method === 'POST') {
    if (!isDev) return problem(403, 'DEVELOPER_ONLY');
    const found = store.records.find((r) => r.summary.id === statusMatch[1]);
    if (!found) return problem(404, 'COMMISSION_RECORD_NOT_FOUND');
    const target = Number(body.targetStatus) as CommissionRecordDetail['summary']['status'];
    if (target === CommissionStatus.Cancelled && found.summary.paidAmount > 0) {
      return problem(409, 'COMMISSION_HAS_PAYMENTS');
    }
    const prev = found.summary.status;
    found.summary.status = target;
    if (target === CommissionStatus.Eligible) found.summary.eligibleAtUtc = now;
    if (target === CommissionStatus.Approved) found.summary.approvedAtUtc = now;
    if (target === CommissionStatus.Cancelled) found.summary.cancellationReason = String(body.reason ?? '');
    found.summary.rowVersion = `crv-${Date.now()}`;
    found.history.unshift({
      id: `ch-${Date.now()}`,
      actorDisplayName: user.fullName,
      eventType: 'COMMISSION_STATUS_CHANGED',
      fromStatus: prev,
      toStatus: target,
      previousAmount: null,
      newAmount: null,
      summary: 'حالة العمولة اتغيرت',
      isInternalOnly: !found.summary.isDisclosedToBrokerage,
      occurredAtUtc: now,
    });
    return json(found.summary);
  }

  // Record Payout (Developer Only)
  const payMatch = /^\/commissions\/records\/([^/]+)\/payments$/.exec(path);
  if (payMatch && method === 'POST') {
    if (!isDev) return problem(403, 'DEVELOPER_ONLY');
    const found = store.records.find((r) => r.summary.id === payMatch[1]);
    if (!found) return problem(404, 'COMMISSION_RECORD_NOT_FOUND');
    const amount = Math.round(Number(body.amount ?? 0) * 100) / 100;
    if (amount <= 0 || amount > found.summary.remainingAmount) {
      return problem(400, 'PAYMENT_EXCEEDS_REMAINING');
    }
    const prev = found.summary.status;
    const prevPaid = found.summary.paidAmount;
    found.summary.paidAmount = Math.round((found.summary.paidAmount + amount) * 100) / 100;
    found.summary.remainingAmount = Math.round((found.summary.totalCommissionAmount - found.summary.paidAmount) * 100) / 100;
    found.summary.status = found.summary.remainingAmount === 0 ? CommissionStatus.Paid : CommissionStatus.PartiallyPaid;
    if (found.summary.remainingAmount === 0) found.summary.paidInFullAtUtc = now;
    found.summary.rowVersion = `crv-${Date.now()}`;
    found.payments.unshift({
      id: `cpay-${Date.now()}`,
      amount,
      currencyCode: found.summary.currencyCode,
      paymentMethod: Number(body.paymentMethod ?? 1) as CommissionPaymentMethodValue,
      referenceNumber: String(body.referenceNumber ?? 'REF'),
      paidAtUtc: now,
      sharedNote: (body.sharedNote as string) ?? null,
      internalFinanceNote: (body.internalFinanceNote as string) ?? null,
      recordedByDisplayName: user.fullName,
      createdAtUtc: now,
    });
    found.history.unshift({
      id: `ch-${Date.now()}`,
      actorDisplayName: user.fullName,
      eventType: 'COMMISSION_PAYMENT_RECORDED',
      fromStatus: prev,
      toStatus: found.summary.status,
      previousAmount: prevPaid,
      newAmount: found.summary.paidAmount,
      summary: `اتسجلت دفعة ${amount.toLocaleString('en-US')} جنيه`,
      isInternalOnly: !found.summary.isDisclosedToBrokerage,
      occurredAtUtc: now,
    });
    return json(found, 201);
  }

  return null;
}

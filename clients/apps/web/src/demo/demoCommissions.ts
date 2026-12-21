import {
  CommissionCalculationType,
  CommissionPaymentMethod,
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
import { DEMO_USERS, type DemoState } from './demoData';

const json = (data: unknown, status = 200) =>
  new Response(data === undefined ? null : JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const problem = (status: number, errorCode: string, detail: string) =>
  json({ status, title: errorCode, detail, errorCode, correlationId: 'demo-com' }, status);

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const ahead = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

interface DemoCommissionsStore {
  plans: CommissionPlanDetail[];
  records: CommissionRecordDetail[];
}

function createInitialStore(): DemoCommissionsStore {
  const plan1: CommissionPlanDetail = {
    plan: {
      id: 'plan-demo-1',
      name: '2026 Palm Crest Flagship Schedule',
      description: 'Official developer commission tiers with VIP brokerage override and Q4 closing booster.',
      projectId: 'p-palm-crest',
      projectName: 'Palm Crest East',
      currencyCode: 'EGP',
      eligibilityTerms: 'Eligible upon 10% down payment clearance & signed sales contract.',
      effectiveFromUtc: ago(720),
      effectiveToUtc: ahead(180),
      isActive: true,
      rulesCount: 3,
      createdAtUtc: ago(720),
      rowVersion: 'cpv1',
    },
    rules: [
      {
        id: 'rule-demo-1',
        commissionPlanId: 'plan-demo-1',
        name: 'Standard Residential Rate',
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
        id: 'rule-demo-2',
        commissionPlanId: 'plan-demo-1',
        name: 'Nile Horizon VIP Partner Tier',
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
        id: 'rule-demo-3',
        commissionPlanId: 'plan-demo-1',
        name: 'December Closing Booster (+0.5%)',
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

  const rec1: CommissionRecordDetail = {
    summary: {
      id: 'com-demo-1',
      referenceCode: 'COM-20261220-9C41AB',
      dealId: 'deal-demo-1',
      dealReference: 'DL-20261220-77C019',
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
      appliedPlanName: '2026 Palm Crest Flagship Schedule',
      appliedRuleSummary: 'Nile Horizon VIP Partner Tier (3%) + Temp Offer: December Closing Booster (+57,000.00)',
      dealValue: 11_400_000,
      calculationType: CommissionCalculationType.Percentage,
      appliedRatePercent: 3.0,
      baseCommissionAmount: 342_000,
      bonusAmount: 57_000,
      totalCommissionAmount: 399_000,
      paidAmount: 199_500,
      remainingAmount: 199_500,
      currencyCode: 'EGP',
      status: CommissionStatus.PartiallyPaid,
      isDisclosedToBrokerage: true,
      eligibilityNotes: '50% paid on contract signature; remaining 50% after 90 days.',
      internalFinanceNotes: 'INTERNAL TREASURY: Approved under Q4 Sales Budget #44-B (Hidden from Brokerage).',
      cancellationReason: null,
      eligibleAtUtc: ago(24),
      approvedAtUtc: ago(16),
      paidInFullAtUtc: null,
      createdAtUtc: ago(30),
      rowVersion: 'crv1',
    },
    payments: [
      {
        id: 'cpay-demo-1',
        amount: 199_500,
        currencyCode: 'EGP',
        paymentMethod: CommissionPaymentMethod.BankTransfer,
        referenceNumber: 'CIB-WIRE-2026-8814',
        paidAtUtc: ago(8),
        sharedNote: 'First 50% commission tranche wired to Nile Horizon corporate account.',
        internalFinanceNote: 'INTERNAL BANK BATCH #19 · Cost Center East-Cairo',
        recordedByDisplayName: 'Karim El-Masry',
        createdAtUtc: ago(8),
      },
    ],
    history: [
      {
        id: 'ch-3',
        actorDisplayName: 'Karim El-Masry',
        eventType: 'COMMISSION_PAYMENT_RECORDED',
        fromStatus: CommissionStatus.Approved,
        toStatus: CommissionStatus.PartiallyPaid,
        previousAmount: 0,
        newAmount: 199_500,
        summary: 'Recorded payout of 199,500.00 EGP via BankTransfer (Ref: CIB-WIRE-2026-8814). Remaining: 199,500.00.',
        isInternalOnly: false,
        occurredAtUtc: ago(8),
      },
      {
        id: 'ch-2',
        actorDisplayName: 'Karim El-Masry',
        eventType: 'COMMISSION_STATUS_CHANGED',
        fromStatus: CommissionStatus.Eligible,
        toStatus: CommissionStatus.Approved,
        previousAmount: null,
        newAmount: null,
        summary: 'Status changed: Eligible -> Approved.',
        isInternalOnly: false,
        occurredAtUtc: ago(16),
      },
      {
        id: 'ch-1',
        actorDisplayName: 'Karim El-Masry',
        eventType: 'COMMISSION_CREATED',
        fromStatus: null,
        toStatus: CommissionStatus.Pending,
        previousAmount: null,
        newAmount: 399_000,
        summary: 'Commission COM-20261220-9C41AB created for Deal DL-20261220-77C019 (399,000.00 EGP).',
        isInternalOnly: false,
        occurredAtUtc: ago(30),
      },
    ],
  };

  return { plans: [plan1], records: [rec1] };
}

let store: DemoCommissionsStore = createInitialStore();

export function resetDemoCommissions() {
  store = createInitialStore();
}

function redactRecordForPersona(rec: CommissionRecordDetail, persona: DemoState['persona']): CommissionRecordDetail {
  if (persona === 'developer') return rec;
  return {
    summary: { ...rec.summary, appliedPlanName: null, internalFinanceNotes: null },
    payments: rec.payments.map((p) => ({ ...p, internalFinanceNote: null })),
    history: rec.history.filter((h) => !h.isInternalOnly),
  };
}

export function handleDemoCommissions(
  method: string,
  path: string,
  urlObj: URL,
  state: DemoState,
  body: Record<string, unknown>,
): Response | null {
  const now = new Date().toISOString();
  const user = DEMO_USERS[state.persona];
  const isDev = state.persona === 'developer';
  const isAdmin = state.persona === 'admin';

  // BR-06 Commercial Neutrality: Platform Admin has ZERO access to company commissions!
  if (isAdmin) {
    return problem(403, 'ACCESS_FORBIDDEN', 'Platform Admin cannot inspect or modify company commissions (BR-06).');
  }

  // Plans & Rules (Developer-only)
  if (path.startsWith('/commissions/plans') || path.startsWith('/commissions/rules') || path === '/commissions/preview') {
    if (!isDev) {
      return problem(403, 'DEVELOPER_ONLY', 'Commission plans belong exclusively to the developer company.');
    }

    if (path === '/commissions/plans' && method === 'GET') {
      return json(store.plans.map((p) => ({ ...p.plan, rulesCount: p.rules.length })));
    }
    if (path === '/commissions/plans' && method === 'POST') {
      const id = `plan-demo-${Date.now().toString(36)}`;
      const project = state.projects.find((p) => p.id === body.projectId);
      const planDetail: CommissionPlanDetail = {
        plan: {
          id,
          name: String(body.name ?? 'New Plan'),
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
      if (idx < 0) return problem(404, 'COMMISSION_PLAN_NOT_FOUND', 'Plan not found.');
      if (method === 'GET') {
        const found = store.plans[idx];
        return found ? json({ plan: { ...found.plan, rulesCount: found.rules.length }, rules: found.rules }) : problem(404, 'COMMISSION_PLAN_NOT_FOUND', 'Not found.');
      }
      if (method === 'DELETE') {
        store.plans.splice(idx, 1);
        return new Response(null, { status: 204 });
      }
    }

    const addRuleMatch = /^\/commissions\/plans\/([^/]+)\/rules$/.exec(path);
    if (addRuleMatch && method === 'POST') {
      const found = store.plans.find((p) => p.plan.id === addRuleMatch[1]);
      if (!found) return problem(404, 'COMMISSION_PLAN_NOT_FOUND', 'Plan not found.');
      const rule = {
        id: `rule-demo-${Date.now().toString(36)}`,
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
      return new Response(null, { status: 204 });
    }

    if (path === '/commissions/preview' && method === 'POST') {
      const dealValue = 11_400_000;
      const base = Math.round(dealValue * 0.03 * 100) / 100;
      const bonus = Math.round(dealValue * 0.005 * 100) / 100;
      const preview: CommissionCalculationPreview = {
        dealId: String(body.dealId ?? 'deal-demo-1'),
        dealReference: 'DL-20261220-77C019',
        projectName: 'Palm Crest East',
        unitCode: 'PC-B204',
        brokerageName: 'Nile Horizon Properties',
        dealValue,
        currencyCode: 'EGP',
        matchedPlanId: 'plan-demo-1',
        matchedPlanName: '2026 Palm Crest Flagship Schedule',
        matchedBaseRuleId: 'rule-demo-2',
        matchedOfferRuleId: 'rule-demo-3',
        calculationType: CommissionCalculationType.Percentage,
        appliedRatePercent: 3.0,
        baseCommissionAmount: base,
        bonusAmount: bonus,
        totalCommissionAmount: base + bonus,
        temporaryOfferApplied: true,
        ruleSummary: 'Nile Horizon VIP Partner Tier (3%) + Temp Offer: December Closing Booster (+57,000.00)',
      };
      return json(preview);
    }
  }

  // Summary
  if (path === '/commissions/summary' && method === 'GET') {
    const visible = store.records
      .filter((r) => isDev || r.summary.isDisclosedToBrokerage)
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
      .filter((r) => isDev || r.summary.isDisclosedToBrokerage)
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
    if (!isDev) return problem(403, 'DEVELOPER_ONLY', 'Developer only.');
    const id = `com-demo-${Date.now().toString(36)}`;
    const ref = `COM-${now.slice(0, 10).replace(/-/g, '')}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
    const total = 285_000;
    const created: CommissionRecordDetail = {
      summary: {
        id,
        referenceCode: ref,
        dealId: String(body.dealId ?? 'deal-demo-new'),
        dealReference: 'DL-20261221-NEW01',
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
        appliedPlanName: '2026 Palm Crest Flagship Schedule',
        appliedRuleSummary: 'Nile Horizon VIP Partner Tier (3%)',
        dealValue: 9_500_000,
        calculationType: CommissionCalculationType.Percentage,
        appliedRatePercent: 3.0,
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
          summary: `Commission ${ref} created (${total.toLocaleString('en-US')} EGP).`,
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
      return problem(404, 'COMMISSION_RECORD_NOT_FOUND', 'Commission record not found.');
    }
    return json(redactRecordForPersona(found, state.persona));
  }

  // Status Transition (Developer Only)
  const statusMatch = /^\/commissions\/records\/([^/]+)\/status$/.exec(path);
  if (statusMatch && method === 'POST') {
    if (!isDev) return problem(403, 'DEVELOPER_ONLY', 'Developer only.');
    const found = store.records.find((r) => r.summary.id === statusMatch[1]);
    if (!found) return problem(404, 'COMMISSION_RECORD_NOT_FOUND', 'Not found.');
    const target = Number(body.targetStatus) as CommissionRecordDetail['summary']['status'];
    if (target === CommissionStatus.Cancelled && found.summary.paidAmount > 0) {
      return problem(409, 'COMMISSION_HAS_PAYMENTS', 'Cannot cancel after payments.');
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
      summary: `Status changed to #${target}.`,
      isInternalOnly: !found.summary.isDisclosedToBrokerage,
      occurredAtUtc: now,
    });
    return json(found.summary);
  }

  // Record Payout (Developer Only)
  const payMatch = /^\/commissions\/records\/([^/]+)\/payments$/.exec(path);
  if (payMatch && method === 'POST') {
    if (!isDev) return problem(403, 'DEVELOPER_ONLY', 'Developer only.');
    const found = store.records.find((r) => r.summary.id === payMatch[1]);
    if (!found) return problem(404, 'COMMISSION_RECORD_NOT_FOUND', 'Not found.');
    const amount = Math.round(Number(body.amount ?? 0) * 100) / 100;
    if (amount <= 0 || amount > found.summary.remainingAmount) {
      return problem(400, 'PAYMENT_EXCEEDS_REMAINING', 'Payment exceeds remaining balance.');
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
      summary: `Recorded payout of ${amount.toLocaleString('en-US')} ${found.summary.currencyCode} (Ref: ${String(body.referenceNumber ?? '')}).`,
      isInternalOnly: !found.summary.isDisclosedToBrokerage,
      occurredAtUtc: now,
    });
    return json(found, 201);
  }

  return null;
}

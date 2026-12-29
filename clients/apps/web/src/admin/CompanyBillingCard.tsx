import { useQuery } from '@tanstack/react-query';
import { adminBillingApi, CompanyType, formatCurrency, formatDay, type AdminCompanyBilling, type BillingRegionCode, type CompanyDetail } from '@yallabroker/core';
import { DataTable, GlassButton, GlassCard, Lines, Modal, Notice, SelectField, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { ADMIN_BILLING_KEY, companyBillingQuery, regionPricesQuery } from './billingQueries';
import { controlCopy } from './controlCopy';
import { usageCopy } from './usageCopy';

const REGIONS = ['EG', 'SA', 'AE'];
const regionOf = (countryCode = '') => (REGIONS.includes(countryCode) ? countryCode : 'INTL') as BillingRegionCode;

/** What the company bought, what it uses, and what the platform team can give it. */
export function CompanyBillingCard({ company }: { company: CompanyDetail }) {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  const { can } = usePermissions();
  const [dialog, setDialog] = useState<'plan' | 'messages'>();
  const billing = useQuery({ ...companyBillingQuery(company.id), enabled: can('platform.billing.view') });
  if (!can('platform.billing.view')) return null;
  return (
    <GlassCard>
      <div className="s-hd">
        <h3 className="s-h2">{t.billing}</h3>
        {can('platform.billing.manage') && (
          <div className="s-chips">
            <GlassButton size="sm" onClick={() => setDialog('plan')}>{t.givePlan}</GlassButton>
            <GlassButton size="sm" variant="glass" onClick={() => setDialog('messages')}>{t.giveMessages}</GlassButton>
          </div>
        )}
      </div>
      <QueryView query={billing}>{(data) => <BillingFacts data={data} companyId={company.id} />}</QueryView>
      {dialog === 'plan' && <PlanDialog company={company} onClose={() => setDialog(undefined)} />}
      {dialog === 'messages' && <MessagesDialog companyId={company.id} onClose={() => setDialog(undefined)} />}
    </GlassCard>
  );
}

function BillingFacts({ data: { usage, subscription, payments, aiMonths }, companyId }: { data: AdminCompanyBilling; companyId: string }) {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  const use = usageCopy[locale];
  const usedOf = (used: number, max: number | null) => use.of(used.toLocaleString('en-US'), max === null ? use.unlimited : max.toLocaleString('en-US'));
  const planName = (locale === 'ar' ? subscription?.planNameAr : subscription?.planNameEn) ?? usage.planCode;
  const running = usage.hasPaidPlan ? subscription : null;
  const startedAt = running?.currentPeriodStartUtc ?? usage.trialStartedAtUtc;
  const endsAt = running?.currentPeriodEndUtc ?? usage.worksUntilUtc;
  const paidOn = running && payments.find((payment) => payment.status === 2 && payment.planCode === running.planCode)?.completedAtUtc;
  return (
    <div className="flex flex-col gap-5">
      <Lines
        ruled
        items={[
          { label: t.plan, value: `${planName} · ${use.states[usage.state]}` },
          { label: use.starts, value: startedAt ? formatDay(startedAt, locale) : '—' },
          { label: use.ends, value: endsAt ? formatDay(endsAt, locale) : '—' },
          { label: use.paid, value: paidOn ? use.paidOn(formatDay(paidOn, locale)) : use.notPaid },
          { label: t.seats, value: usedOf(usage.usedSeats, usage.maxSeats) },
          { label: t.projects, value: usedOf(usage.usedProjects, usage.maxProjects) },
          { label: t.messages, value: usedOf(usage.aiMessagesUsedThisMonth, usage.monthlyAiMessages) },
          { label: t.extraMessages, value: usage.purchasedAiMessages },
        ]}
      />
      {usage.monthlyAiMessages !== null && (
        <section>
          <h4 className="mb-2 text-sm font-semibold">{use.history}</h4>
          {aiMonths.length === 0 ? (
            <p className="s-sub">{use.noHistory}</p>
          ) : (
            <Lines ruled items={aiMonths.map(({ month, messages }) => ({ label: month.slice(0, 7), value: messages.toLocaleString('en-US') }))} />
          )}
        </section>
      )}
      <section>
        <h4 className="mb-2 text-sm font-semibold">{t.payments}</h4>
        {payments.length === 0 ? (
          <p className="s-sub">{t.noPayments}</p>
        ) : (
          <DataTable
            label={t.payments}
            rows={payments}
            rowKey={(row) => row.id}
            columns={[
              { key: 'date', header: t.date, cell: (row) => formatDay(row.completedAtUtc ?? row.createdAtUtc, locale) },
              { key: 'item', header: t.item, cell: (row) => <bdi dir="ltr">{row.planCode}{row.quantity > 1 && ` × ${row.quantity}`}</bdi> },
              { key: 'amount', header: t.amount, cell: (row) => formatCurrency((row.paidAmountCents ?? row.expectedAmountCents) / 100, row.currencyCode, locale) },
              { key: 'status', header: t.status, cell: (row) => <StatusPill tone={row.status === 2 ? 'success' : row.status === 3 ? 'danger' : 'neutral'}>{t.paymentStatus[row.status]}</StatusPill> },
              { key: 'receipt', header: t.receipt, headerHidden: true, cell: (row) => row.status === 2 && <Link to={`/admin/companies/${companyId}/receipts/${row.id}`} className="s-link">{t.receipt}</Link> },
            ]}
          />
        )}
      </section>
    </div>
  );
}

function PlanDialog({ company, onClose }: { company: CompanyDetail; onClose: () => void }) {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  const prices = useQuery(regionPricesQuery(regionOf(company.countryCode))).data;
  const plans = ((company.companyType === CompanyType.Developer ? prices?.developerPlans : prices?.brokeragePlans) ?? []).filter((plan) => plan.actualAmount > 0);
  const give = useAction((body: { planCode: string; months: number; reason: string }) => adminBillingApi.grantPlan(company.id, body), {
    done: t.given, refresh: [ADMIN_BILLING_KEY, ['company', company.id]], onDone: onClose,
  });
  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={t.givePlan} description={t.givePlanText}>
      <form className="flex flex-col gap-5" onSubmit={onFields<'planCode' | 'months' | 'reason'>(({ planCode, months, reason }) => give.run({ planCode, months: Number(months), reason }))}>
        {give.error && <Notice tone="danger">{give.error}</Notice>}
        <SelectField name="planCode" label={t.plan} options={plans.map((plan) => ({ value: plan.planCode, label: locale === 'ar' ? plan.nameAr : plan.nameEn }))} />
        <TextField name="months" type="number" min={1} max={12} defaultValue={1} required label={t.months} />
        <TextField name="reason" maxLength={300} required label={t.reason} />
        <GlassButton type="submit" disabled={give.busy || plans.length === 0}>{t.give}</GlassButton>
      </form>
    </Modal>
  );
}

function MessagesDialog({ companyId, onClose }: { companyId: string; onClose: () => void }) {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  const give = useAction((body: { messages: number; reason: string }) => adminBillingApi.grantAiMessages(companyId, body), { done: t.given, refresh: [ADMIN_BILLING_KEY], onDone: onClose });
  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={t.giveMessages} description={t.giveMessagesText}>
      <form className="flex flex-col gap-5" onSubmit={onFields<'messages' | 'reason'>(({ messages, reason }) => give.run({ messages: Number(messages), reason }))}>
        {give.error && <Notice tone="danger">{give.error}</Notice>}
        <TextField name="messages" type="number" min={1} max={100_000} defaultValue={500} required label={t.count} />
        <TextField name="reason" maxLength={300} required label={t.reason} />
        <GlassButton type="submit" disabled={give.busy}>{t.give}</GlassButton>
      </form>
    </Modal>
  );
}

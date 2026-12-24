import { useQuery } from '@tanstack/react-query';
import {
  billingApi,
  CompanyType,
  formatBillingRegionLabel,
  formatCurrency,
  formatDay,
  PaymentTransactionStatus,
  SubscriptionStatus,
  type CompanyUsage,
  type PaymentTransaction,
  type RegionalPlanItem,
} from '@yallabroker/core';
import { planFeatureText, publicPagesCopy } from '@yallabroker/core/copy';
import { buttonClass, cn, DataTable, GlassButton, GlassCard, Lines, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { Check, Minus, Plus } from '@yallabroker/ui/icons';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { onFields } from '../account/onFields';
import { projectsQuery } from '../developer/queries';
import { documentCopy } from '../documents/copy';
import { usePermissions } from '../portal/permissions';
import { planCatalogQuery, subscriptionQuery } from '../portal/SideMenu';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { useAction } from '../session/useAction';
import { membersQuery } from '../team/queries';
import { billingCopy } from './copy';
import { useCheckout } from './useCheckout';
import { useNow } from '../session/useNow';

const DAY = 86_400_000;
const NEAR_LIMIT = 85;
const MAX_QUANTITY = 20;
const PAYMENT_TONE = { 1: 'gold', 2: 'success', 3: 'danger', 4: 'neutral' } as const;

interface Discount {
  code: string;
  percentOff: number;
  planCode: string | null;
}

const usageQuery = { queryKey: ['billing', 'usage'] as const, queryFn: billingApi.getUsage };

export function BillingPage() {
  const { locale } = useLocale();
  const t = billingCopy[locale];
  const isBrokerage = useUser().companyType === CompanyType.Brokerage;
  const plansRef = useRef<HTMLElement>(null);
  const catalog = useQuery(planCatalogQuery);
  const saved = useQuery(subscriptionQuery).data;
  const checkout = useCheckout();
  const [discount, setDiscount] = useState<Discount>();
  const check = useAction(billingApi.checkDiscount, { onDone: setDiscount });
  const now = useNow();

  return (
    <QueryView query={catalog}>
      {(prices) => {
        const plans = isBrokerage ? prices.brokeragePlans : prices.developerPlans;
        const nameOf = (code: string) => {
          const plan = [...plans, ...prices.addOns, ...prices.launchBoosts].find((item) => item.planCode === code);
          return plan ? (locale === 'ar' ? plan.nameAr : plan.nameEn) : code;
        };
        const active = saved?.status === SubscriptionStatus.Active ? saved : null;
        const days = active ? Math.max(0, Math.ceil((Date.parse(active.currentPeriodEndUtc) - now) / DAY)) : 0;
        const length = active ? Date.parse(active.currentPeriodEndUtc) - Date.parse(active.currentPeriodStartUtc) : 1;
        return (
          <div className="s-row">
            {checkout.error && <Notice tone="danger">{checkout.error}</Notice>}
            <section className="s-hero slim">
              <div className="s-hero-text">
                <p className="s-sub">{active ? t.plan(nameOf(active.planCode)) : isBrokerage ? t.free : t.noPlan}</p>
                <h2 className="s-title">{active ? t.daysLeft(days) : t.plans}</h2>
                <p className="s-sub">
                  {active
                    ? t.ends(formatDay(active.currentPeriodEndUtc, locale), formatCurrency(active.lockedActualAmount, active.currencyCode, locale))
                    : saved
                      ? t.ended(nameOf(saved.planCode), formatDay(saved.currentPeriodEndUtc, locale))
                      : t.choose}
                </p>
                {active && <span aria-hidden className="s-meter w-full"><i style={{ width: `${Math.min(100, 100 - (days * DAY * 100) / length)}%` }} /></span>}
                <p className="s-chips">
                  <StatusPill>{t.region(formatBillingRegionLabel(prices.resolvedRegion, prices.currencyCode, locale))}</StatusPill>
                  {active?.grantsPlatformVip && <StatusPill tone="vip">{t.vip}</StatusPill>}
                </p>
                <div className="s-chips mt-auto pt-1">
                  {saved && (
                    <GlassButton disabled={checkout.busy} onClick={() => checkout.pay({ planCode: saved.planCode, quantity: 1 })}>{t.renew}</GlassButton>
                  )}
                  <GlassButton variant="glass" onClick={() => plansRef.current?.scrollIntoView({ behavior: 'smooth' })}>{t.bigger}</GlassButton>
                </div>
              </div>
              <Usage isBrokerage={isBrokerage} />
            </section>

            <div className="s-row s-g53">
              <AddOns
                items={prices.addOns.filter((item) => item.planCode !== (isBrokerage ? 'ADDON_SEAT_DEV' : 'ADDON_SEAT_BRK') && !(isBrokerage && item.planCode.includes('AI')))}
                busy={checkout.busy}
                onPay={checkout.pay}
              />
              <Payments nameOf={nameOf} />
            </div>

            <section ref={plansRef} className="s-row scroll-mt-4">
              <p className="s-chips px-1.5">
                <StatusPill tone="vip">{t.offer}</StatusPill>
                <StatusPill tone="success">{t.noCommission}</StatusPill>
              </p>
              <form className="flex flex-wrap items-end gap-2 px-1.5" onSubmit={onFields<'code'>(({ code }) => check.run(code))}>
                <TextField name="code" dir="ltr" maxLength={30} required label={t.discountCode} />
                <GlassButton type="submit" variant="glass" disabled={check.busy}>{t.discountApply}</GlassButton>
                {discount && <StatusPill tone="lime">{t.discountOn(discount.code, discount.percentOff)}</StatusPill>}
              </form>
              {check.error && <Notice tone="danger">{check.error}</Notice>}
              <div className={cn('s-row', plans.length > 3 ? 's-g4' : 's-g3')}>
                {plans.map((plan) => (
                  <PlanOption
                    key={plan.planCode}
                    plan={plan}
                    percentOff={discount && (discount.planCode ?? plan.planCode) === plan.planCode ? discount.percentOff : 0}
                    isCurrent={active ? active.planCode === plan.planCode : plan.actualAmount === 0}
                    opening={checkout.busyPlan === plan.planCode}
                    disabled={checkout.busy}
                    onPay={() => checkout.pay({
                      planCode: plan.planCode,
                      quantity: 1,
                      discountCode: discount && (discount.planCode ?? plan.planCode) === plan.planCode ? discount.code : undefined,
                    })}
                  />
                ))}
              </div>
            </section>
          </div>
        );
      }}
    </QueryView>
  );
}

function Usage({ isBrokerage }: { isBrokerage: boolean }) {
  const { locale } = useLocale();
  const t = billingCopy[locale];
  const { can } = usePermissions();
  const usage = useQuery(usageQuery).data;
  const people = useQuery({ ...membersQuery(''), enabled: can('team.view') }).data;
  const projects = useQuery({ ...projectsQuery, enabled: !isBrokerage && can('projects.view') }).data;
  if (!usage) return <div className="s-card" aria-busy />;

  const line = (label: string, used: number | undefined, max: number | null) => ({
    label,
    value: used === undefined ? '—' : t.of(used.toLocaleString('en-US'), max === null ? t.unlimited : max.toLocaleString('en-US')),
    percent: used === undefined || max === null || max === 0 ? 0 : (used / max) * 100,
  });
  const lines = [
    ...(isBrokerage ? [] : [line(t.messages, usage.aiMessagesUsedThisMonth, usage.monthlyAiMessages)]),
    line(t.people, countPeople(people), usage.maxSeats),
    ...(isBrokerage ? [] : [line(t.projects, projects?.length, usage.maxProjects)]),
  ];
  return (
    <div className="s-card">
      <h2 className="s-h2 mb-3">{t.usage}</h2>
      <Lines items={lines} />
      <UsageNote usage={usage} near={lines.some(({ percent }) => percent >= NEAR_LIMIT)} />
    </div>
  );
}

const countPeople = (people: unknown) =>
  Array.isArray(people) ? people.length : (people as { totalCount?: number } | undefined)?.totalCount;

function UsageNote({ usage, near }: { usage: CompanyUsage; near: boolean }) {
  const { locale } = useLocale();
  const t = billingCopy[locale];
  return (
    <p className="s-note mt-3">
      {near ? t.nearly : t.enough}
      {usage.purchasedAiMessages > 0 && ` ${t.extra(usage.purchasedAiMessages.toLocaleString('en-US'))}`}
    </p>
  );
}

function AddOns({ items, busy, onPay }: { items: RegionalPlanItem[]; busy: boolean; onPay: (order: { planCode: string; quantity: number }) => void }) {
  const { locale } = useLocale();
  const t = billingCopy[locale];
  // The payment page takes one kind of add-on at a time.
  const [chosen, setChosen] = useState({ planCode: '', quantity: 0 });
  const item = items.find(({ planCode }) => planCode === chosen.planCode);
  return (
    <GlassCard>
      <h2 className="s-h2">{t.addOns}</h2>
      <p className="s-sub mb-2">{t.addOnsText}</p>
      <ul className="divide-y divide-hairline">
        {items.map((addOn) => {
          const name = locale === 'ar' ? addOn.nameAr : addOn.nameEn;
          const quantity = addOn.planCode === chosen.planCode ? chosen.quantity : 0;
          const set = (next: number) => setChosen({ planCode: addOn.planCode, quantity: Math.min(MAX_QUANTITY, Math.max(0, next)) });
          return (
            <li key={addOn.planCode} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold">{name}</h3>
                <p className="s-sub">{formatCurrency(addOn.actualAmount, addOn.currencyCode, locale)} {t.each}</p>
              </div>
              <button type="button" className={buttonClass({ variant: 'glass', size: 'icon' })} aria-label={t.less(name)} disabled={quantity === 0} onClick={() => set(quantity - 1)}><Minus aria-hidden className="size-4" /></button>
              <output aria-live="polite" className="w-7 text-center font-semibold tabular-nums">{quantity}</output>
              <button type="button" className={buttonClass({ variant: 'glass', size: 'icon' })} aria-label={t.more(name)} onClick={() => set(quantity + 1)}><Plus aria-hidden className="size-4" /></button>
            </li>
          );
        })}
      </ul>
      <div className="s-hd mt-2 mb-0 border-t border-hairline pt-3">
        <div>
          <p className="s-sub">{t.total}</p>
          <p className="s-big">{formatCurrency((item?.actualAmount ?? 0) * chosen.quantity, items[0]?.currencyCode ?? 'EGP', locale)}</p>
        </div>
        <GlassButton disabled={busy || !item || chosen.quantity === 0} onClick={() => onPay(chosen)}>{t.pay}</GlassButton>
      </div>
      <p className="s-sub mt-1">{t.oneAtATime}</p>
    </GlassCard>
  );
}

function Payments({ nameOf }: { nameOf: (code: string) => string }) {
  const { locale } = useLocale();
  const t = billingCopy[locale];
  const payments = useQuery({ queryKey: ['billing', 'transactions'] as const, queryFn: () => billingApi.listTransactions(1, 20) });
  return (
    <GlassCard>
      <h2 className="s-h2 mb-2">{t.invoices}</h2>
      <QueryView query={payments}>
        {({ items }) =>
          items.length === 0 ? (
            <p className="s-sub py-4">{t.noInvoices}</p>
          ) : (
            <DataTable<PaymentTransaction>
              label={t.invoices}
              rows={items}
              rowKey={(payment) => payment.id}
              columns={[
                {
                  key: 'item',
                  header: t.item,
                  cell: (payment) => (
                    <Link to={`/billing/success?tx=${encodeURIComponent(payment.id)}`} className="font-medium underline-offset-4 hover:underline">
                      {nameOf(payment.planCode)}
                      <small className="s-sub block">{formatDay(payment.createdAtUtc, locale)}</small>
                    </Link>
                  ),
                },
                { key: 'amount', header: t.amount, cell: (payment) => formatCurrency(payment.expectedAmountCents / 100, payment.currencyCode, locale) },
                { key: 'status', header: t.status, cell: (payment) => <StatusPill tone={PAYMENT_TONE[payment.status]}>{t.statuses[payment.status]}</StatusPill> },
                {
                  key: 'receipt',
                  header: documentCopy[locale].openReceipt,
                  headerHidden: true,
                  cell: (payment) => payment.status === PaymentTransactionStatus.Succeeded && <Link to={`/portal/receipts/${payment.id}`} className="s-link">{documentCopy[locale].openReceipt}</Link>,
                },
              ]}
            />
          )
        }
      </QueryView>
      <p className="s-chips mt-3">
        <Link to="/refunds" className="s-link">{publicPagesCopy[locale].billing.refunds}</Link>
        <Link to="/portal/support" className="s-link">{publicPagesCopy[locale].billing.problem}</Link>
      </p>
    </GlassCard>
  );
}

function PlanOption({ plan, percentOff, isCurrent, opening, disabled, onPay }: { plan: RegionalPlanItem; percentOff: number; isCurrent: boolean; opening: boolean; disabled: boolean; onPay: () => void }) {
  const { locale } = useLocale();
  const t = billingCopy[locale];
  const showsDiscount = percentOff > 0 && plan.actualAmount > 0 && !isCurrent;
  const price = (amount: number) => formatCurrency(amount, plan.currencyCode, locale, { startsAt: plan.startsAt });
  return (
    <article className={cn('s-card flex flex-col gap-3', isCurrent && 'outline-2 outline-[#1fa97b]')}>
      <div className="s-hd mb-0">
        <h3 className="s-h2">{locale === 'ar' ? plan.nameAr : plan.nameEn}</h3>
        {isCurrent ? <StatusPill tone="success">{t.current}</StatusPill> : plan.marketingDiscountBadge && <StatusPill tone="vip"><bdi dir="ltr">{plan.marketingDiscountBadge}</bdi></StatusPill>}
      </div>
      <div>
        <p className="s-big">{plan.actualAmount === 0 ? t.included : price(showsDiscount ? (plan.actualAmount * (100 - percentOff)) / 100 : plan.actualAmount)}</p>
        <p className="s-sub">
          {plan.displayOriginalAmount !== null && <><s>{price(plan.displayOriginalAmount)}</s>{' '}</>}
          {plan.actualAmount > 0 && (showsDiscount ? t.firstPayment(price(plan.actualAmount)) : t.perMonth)}
        </p>
      </div>
      <ul className="grid gap-1.5 text-sm">
        {plan.features.map((feature) => (
          <li key={feature} className="flex gap-2">
            <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-(--s-available)" />
            {planFeatureText(feature, locale)}
          </li>
        ))}
      </ul>
      {plan.actualAmount > 0 && !isCurrent && (
        <GlassButton
          variant={plan.isHighlighted ? 'primary' : 'glass'}
          className="mt-auto self-start"
          aria-label={`${t.choosePlan}: ${locale === 'ar' ? plan.nameAr : plan.nameEn}`}
          disabled={disabled}
          onClick={onPay}
        >
          {opening ? t.opening : t.choosePlan}
        </GlassButton>
      )}
    </article>
  );
}

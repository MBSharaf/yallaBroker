import { useQuery } from '@tanstack/react-query';
import { formatCurrency, type BillingRegionCode, type RegionalPlanItem } from '@yallabroker/core';
import { DataTable, GlassCard, Lines, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { QueryView } from '../session/QueryView';
import { regionPricesQuery } from './billingQueries';
import { adminHomeCopy } from './copy';

const REGIONS: { code: BillingRegionCode; currency: string }[] = [
  { code: 'EG', currency: 'EGP' },
  { code: 'SA', currency: 'SAR' },
  { code: 'AE', currency: 'AED' },
  { code: 'INTL', currency: 'USD' },
];

export function AdminPricesPage() {
  const { locale } = useLocale();
  const t = adminHomeCopy[locale];
  const [region, setRegion] = useState<BillingRegionCode>('EG');
  const prices = useQuery(regionPricesQuery(region));
  const name = (plan: RegionalPlanItem) => (locale === 'ar' ? plan.nameAr : plan.nameEn);
  const money = (plan: RegionalPlanItem, amount: number) => formatCurrency(amount, plan.currencyCode, locale, { startsAt: plan.startsAt });
  return (
    <div className="s-row">
      <div className="s-chips">
        {REGIONS.map(({ code, currency }) => (
          <button key={code} type="button" className="s-pill s-sm" aria-pressed={region === code} onClick={() => setRegion(code)}>
            {t.regions[code]} ({currency})
          </button>
        ))}
      </div>
      <QueryView query={prices}>
        {({ developerPlans, brokeragePlans, addOns, launchBoosts }) => (
          <div className="s-row s-g53">
            <GlassCard>
              <h2 className="s-h2 mb-2">{t.monthly}</h2>
              <DataTable
                label={t.monthly}
                rows={[...developerPlans.map((plan) => ({ plan, side: t.developer })), ...brokeragePlans.map((plan) => ({ plan, side: t.brokerage }))]}
                rowKey={({ plan }) => plan.planCode}
                columns={[
                  { key: 'plan', header: t.plan, cell: ({ plan, side }) => `${side}: ${name(plan)}` },
                  { key: 'old', header: t.oldPrice, cell: ({ plan }) => (plan.displayOriginalAmount === null ? '—' : <s className="text-ink-soft">{money(plan, plan.displayOriginalAmount)}</s>) },
                  { key: 'price', header: t.price, cell: ({ plan }) => <strong className="font-semibold">{plan.actualAmount === 0 ? t.free : money(plan, plan.actualAmount)}</strong> },
                ]}
              />
            </GlassCard>
            <div className="s-stack">
              <GlassCard>
                <h2 className="s-h2 mb-3">{t.extras}</h2>
                <Lines ruled items={[...addOns, ...launchBoosts].map((plan) => ({ label: name(plan), value: money(plan, plan.actualAmount) }))} />
              </GlassCard>
              <section className="s-card s-deep">
                <h2 className="s-h2">{t.shownOnly}</h2>
                <p className="s-sub mt-1">{t.shownOnlyText}</p>
              </section>
            </div>
          </div>
        )}
      </QueryView>
      <p className="s-note">{t.regionNote}</p>
    </div>
  );
}

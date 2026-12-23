import { useQuery } from '@tanstack/react-query';
import { adminBillingApi, formatCurrency, type BillingRegionCode, type RegionalPlanItem } from '@yallabroker/core';
import { DataTable, GlassButton, GlassCard, Lines, Modal, Notice, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { numberOrNull } from '../developer/formValues';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { ADMIN_BILLING_KEY, regionPricesQuery } from './billingQueries';
import { controlCopy } from './controlCopy';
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
  const { can } = usePermissions();
  const own = controlCopy[locale];
  const [editing, setEditing] = useState<RegionalPlanItem>();
  const prices = useQuery(regionPricesQuery(region));
  const name = (plan: RegionalPlanItem) => (locale === 'ar' ? plan.nameAr : plan.nameEn);
  const mayEdit = can('platform.billing.manage');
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
                  { key: 'edit', header: own.edit, headerHidden: true, cell: ({ plan }) => mayEdit && plan.actualAmount > 0 && <EditButton plan={plan} onEdit={setEditing} /> },
                ]}
              />
            </GlassCard>
            <div className="s-stack">
              <GlassCard>
                <h2 className="s-h2 mb-3">{t.extras}</h2>
                <Lines ruled items={[...addOns, ...launchBoosts].map((plan) => ({ label: name(plan), value: <>{money(plan, plan.actualAmount)} {mayEdit && <EditButton plan={plan} onEdit={setEditing} />}</> }))} />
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
      {editing && <PriceDialog key={editing.planCode} plan={editing} region={region} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function EditButton({ plan, onEdit }: { plan: RegionalPlanItem; onEdit: (plan: RegionalPlanItem) => void }) {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  return <GlassButton size="sm" variant="glass" aria-label={`${t.edit}: ${locale === 'ar' ? plan.nameAr : plan.nameEn}`} onClick={() => onEdit(plan)}>{t.edit}</GlassButton>;
}

function PriceDialog({ plan, region, onClose }: { plan: RegionalPlanItem; region: BillingRegionCode; onClose: () => void }) {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  const save = useAction((body: { actualAmount: number; originalAmount: number | null }) => adminBillingApi.savePrice(plan.planCode, region, body), {
    done: t.priceSaved, refresh: [ADMIN_BILLING_KEY, ['billing']], onDone: onClose,
  });
  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={t.editPrice(locale === 'ar' ? plan.nameAr : plan.nameEn)} description={t.priceText}>
      <form
        className="flex flex-col gap-5"
        onSubmit={onFields<'actual' | 'original'>(({ actual, original }) => save.run({ actualAmount: Number(actual), originalAmount: numberOrNull(original) }))}
      >
        {save.error && <Notice tone="danger">{save.error}</Notice>}
        <TextField name="actual" type="number" min={1} step="0.01" required label={`${t.newPrice} (${plan.currencyCode})`} defaultValue={plan.actualAmount} />
        <TextField name="original" type="number" min={1} step="0.01" label={`${t.crossedOut} (${plan.currencyCode})`} defaultValue={plan.displayOriginalAmount ?? ''} />
        <GlassButton type="submit" disabled={save.busy}>{t.savePrice}</GlassButton>
      </form>
    </Modal>
  );
}

import { useQuery } from '@tanstack/react-query';
import { adminBillingApi, formatDate, type DiscountCode, type DiscountCodeInput } from '@yallabroker/core';
import { EmptyState, GlassButton, GlassCard, Modal, Notice, SelectField, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { Percent, Plus } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { numberOrNull, textOrNull } from '../developer/formValues';
import { usePermissions } from '../portal/permissions';
import { toLocalInput } from '../session/localInput';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { useNow } from '../session/useNow';
import { ADMIN_BILLING_KEY, discountCodesQuery, regionPricesQuery } from './billingQueries';
import { controlCopy } from './controlCopy';

const MONTH = 30 * 86_400_000;

export function AdminDiscountsPage() {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  const { can } = usePermissions();
  const [creating, setCreating] = useState(false);
  const codes = useQuery(discountCodesQuery);
  const addButton = can('platform.billing.manage') && (
    <GlassButton onClick={() => setCreating(true)}><Plus aria-hidden className="size-4" />{t.newCode}</GlassButton>
  );
  return (
    <div className="s-row">
      <QueryView query={codes}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title={t.codesEmpty} text={t.codesEmptyText} icon={<Percent className="size-7" />}>{addButton}</EmptyState>
          ) : (
            <>
              {addButton && <div>{addButton}</div>}
              <div className="s-row s-g3">{items.map((item) => <CodeCard key={item.id} item={item} />)}</div>
            </>
          )
        }
      </QueryView>
      {creating && <NewCodeDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function CodeCard({ item }: { item: DiscountCode }) {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  const { can } = usePermissions();
  const now = useNow();
  const stop = useAction(() => adminBillingApi.stopDiscountCode(item.id), { refresh: [ADMIN_BILLING_KEY] });
  const state = item.isStopped ? t.stopped : item.isOpen ? t.open : Date.parse(item.startsAtUtc) > now ? t.waiting : t.ended;
  return (
    <GlassCard className="flex flex-col gap-3">
      <div className="s-chips">
        <StatusPill tone={item.isOpen ? 'success' : 'neutral'}>{state}</StatusPill>
        <StatusPill tone="lime"><bdi dir="ltr">{`-${item.percentOff}%`}</bdi></StatusPill>
      </div>
      <h2 className="s-h2"><bdi dir="ltr">{item.code}</bdi></h2>
      <p className="s-sub">{item.planCode ? <bdi dir="ltr">{item.planCode}</bdi> : t.anyPlan} · {t.uses(item.uses, item.maxUses)}</p>
      <p className="s-sub">{formatDate(item.startsAtUtc, locale)} – {formatDate(item.endsAtUtc, locale)}</p>
      {stop.error && <Notice tone="danger">{stop.error}</Notice>}
      {!item.isStopped && Date.parse(item.endsAtUtc) > now && can('platform.billing.manage') && (
        <GlassButton size="sm" variant="glass" className="mt-auto self-start text-danger" disabled={stop.busy} aria-label={`${t.stop}: ${item.code}`} onClick={() => stop.run()}>{t.stop}</GlassButton>
      )}
    </GlassCard>
  );
}

function NewCodeDialog({ onClose }: { onClose: () => void }) {
  const { locale } = useLocale();
  const t = controlCopy[locale];
  const now = useNow();
  const prices = useQuery(regionPricesQuery('EG')).data;
  const plans = [...(prices?.developerPlans ?? []), ...(prices?.brokeragePlans ?? [])].filter((plan) => plan.actualAmount > 0);
  const create = useAction((body: DiscountCodeInput) => adminBillingApi.createDiscountCode(body), { refresh: [ADMIN_BILLING_KEY], onDone: onClose });
  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={t.newCode} description={t.codesEmptyText}>
      <form
        className="flex flex-col gap-5"
        onSubmit={onFields<'code' | 'percent' | 'planCode' | 'maxUses' | 'starts' | 'ends'>((fields) =>
          create.run({
            code: fields.code, percentOff: Number(fields.percent), planCode: textOrNull(fields.planCode), maxUses: numberOrNull(fields.maxUses),
            startsAtUtc: new Date(fields.starts).toISOString(), endsAtUtc: new Date(fields.ends).toISOString(),
          }))}
      >
        {create.error && <Notice tone="danger">{create.error}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="code" dir="ltr" pattern="[A-Za-z0-9-]{3,30}" required label={t.code} hint={t.codeHint} />
          <TextField name="percent" type="number" min={1} max={90} required label={t.percent} />
        </div>
        <SelectField
          name="planCode"
          label={t.plan}
          options={[{ value: '', label: t.anyPlan }, ...plans.map((plan) => ({ value: plan.planCode, label: `${plan.planCode.startsWith('DEV') ? t.developer : t.brokerage}: ${locale === 'ar' ? plan.nameAr : plan.nameEn}` }))]}
        />
        <TextField name="maxUses" type="number" min={1} label={t.maxUses} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField name="starts" type="datetime-local" dir="ltr" required label={t.starts} defaultValue={toLocalInput(now)} />
          <TextField name="ends" type="datetime-local" dir="ltr" required label={t.ends} defaultValue={toLocalInput(now + MONTH)} />
        </div>
        <GlassButton type="submit" disabled={create.busy}>{t.create}</GlassButton>
      </form>
    </Modal>
  );
}

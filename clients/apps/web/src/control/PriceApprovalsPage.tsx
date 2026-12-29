import { useQuery } from '@tanstack/react-query';
import { companyControl, formatDate, formatMoney, PriceApprovalStatus, type PriceApproval } from '@yallabroker/core';
import { companyControlCopy } from '@yallabroker/core/copy';
import { EmptyState, GlassButton, GlassCard, Modal, Notice, Pairs, StatusPill, TextField, useLocale, type StatusPillProps } from '@yallabroker/ui';
import { BadgeCheck, SlidersHorizontal } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { DEVELOPER_KEY } from '../developer/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { APPROVALS_KEY, approvalsQuery, PRICE_RULE_KEY, priceRuleQuery } from './queries';

const TONES: Record<PriceApproval['status'], StatusPillProps['tone']> = { 1: 'lime', 2: 'success', 3: 'danger' };

/** Prices below the company's limit that wait for a manager, and the limit itself. */
export function PriceApprovalsPage() {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const approvals = useQuery(approvalsQuery);
  return (
    <div className="s-row">
      <PriceLimitCard />
      <QueryView query={approvals} shape="table">
        {(items) =>
          items.length === 0 ? (
            <EmptyState title={t.approvalsEmpty} text={t.approvalsEmptyText} icon={<BadgeCheck className="size-7" />} />
          ) : (
            <div className="s-row s-g3">{items.map((item) => <ApprovalCard key={item.id} item={item} />)}</div>
          )
        }
      </QueryView>
    </div>
  );
}

function PriceLimitCard() {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const { can } = usePermissions();
  const [open, setOpen] = useState(false);
  const rule = useQuery(priceRuleQuery).data;
  const save = useAction((percent: number | null) => companyControl.savePriceRule(percent), { done: t.priceLimitSaved, refresh: [PRICE_RULE_KEY], onDone: () => setOpen(false) });
  if (!rule) return null;
  return (
    <GlassCard className="flex flex-wrap items-center justify-between gap-3">
      <p>{t.priceLimitNow(rule.maxDropPercent)}</p>
      {can('units.price.approve') && (
        <GlassButton type="button" variant="glass" onClick={() => setOpen(true)}>
          <SlidersHorizontal aria-hidden className="size-4" />
          {t.priceLimit}
        </GlassButton>
      )}
      <Modal open={open} onClose={() => setOpen(false)} closeLabel={t.close} title={t.priceLimit} description={t.priceLimitText}>
        <form className="flex flex-col gap-5" onSubmit={onFields<'percent'>(({ percent }) => save.run(percent ? Number(percent) : null))}>
          {save.error && <Notice tone="danger">{save.error}</Notice>}
          <TextField name="percent" type="number" min={1} max={90} label={t.priceLimitField} hint={t.priceLimitHint} defaultValue={rule.maxDropPercent ?? ''} />
          <GlassButton type="submit" disabled={save.busy}>{t.save}</GlassButton>
        </form>
      </Modal>
    </GlassCard>
  );
}

function ApprovalCard({ item }: { item: PriceApproval }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const { can } = usePermissions();
  const [refusing, setRefusing] = useState(false);
  const decide = useAction((body: { approve: boolean; reason?: string }) => companyControl.decidePriceApproval(item.id, body), {
    refresh: [APPROVALS_KEY, DEVELOPER_KEY],
    onDone: () => setRefusing(false),
  });
  const waits = item.status === PriceApprovalStatus.Waiting;
  return (
    <GlassCard className="flex flex-col gap-3">
      <div className="s-chips">
        <StatusPill tone={TONES[item.status]}>{t.approvalStatuses[item.status]}</StatusPill>
        <StatusPill>{t.approvalDrop(Math.round((1 - item.newPrice / item.currentPrice) * 100))}</StatusPill>
      </div>
      <div>
        <h2 className="s-h2"><bdi dir="ltr">{item.unitCode}</bdi></h2>
        <p className="s-sub"><bdi>{item.projectName}</bdi></p>
      </div>
      <Pairs items={[{ label: t.logBefore, value: formatMoney(item.currentPrice, locale) }, { label: t.logAfter, value: formatMoney(item.newPrice, locale) }]} />
      <p className="s-sub">{t.approvalBy(item.requestedByName ?? t.noName)} · {formatDate(item.createdAtUtc, locale)}</p>
      {item.note && <p className="text-sm wrap-anywhere">{item.note}</p>}
      {item.decisionReason && <p className="text-sm wrap-anywhere">{t.reason}: {item.decisionReason}</p>}
      {decide.error && !refusing && <Notice tone="danger">{decide.error}</Notice>}
      {waits && can('units.price.approve') && (
        <div className="s-chips">
          <GlassButton type="button" size="sm" disabled={decide.busy} onClick={() => decide.run({ approve: true })}>{t.approve}</GlassButton>
          <GlassButton type="button" size="sm" variant="danger" disabled={decide.busy} onClick={() => setRefusing(true)}>{t.refuse}</GlassButton>
        </div>
      )}
      <Modal open={refusing} onClose={() => setRefusing(false)} closeLabel={t.close} title={t.refuseTitle}>
        <form className="flex flex-col gap-5" onSubmit={onFields<'reason'>(({ reason }) => decide.run({ approve: false, reason }))}>
          {decide.error && <Notice tone="danger">{decide.error}</Notice>}
          <TextField name="reason" required maxLength={500} label={t.reason} />
          <GlassButton type="submit" variant="danger" disabled={decide.busy}>{t.refuse}</GlassButton>
        </form>
      </Modal>
    </GlassCard>
  );
}

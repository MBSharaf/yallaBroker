import { useQuery } from '@tanstack/react-query';
import { clientControl, formatDate, type FollowUp } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { Check, Trash2 } from '@yallabroker/ui/icons';
import { Link } from 'react-router';
import { onFields } from '../account/onFields';
import { useAction } from '../session/useAction';
import { useNow } from '../session/useNow';
import { FOLLOW_UPS_KEY, followUpsQuery } from './queries';

const DAY = 86_400_000;

/** `datetime-local` works in the time of the device, without a zone. */
const toInput = (time: number) => new Date(time - new Date(time).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** The reminders of one client, with a short form to add one. */
export function LeadFollowUps({ leadId }: { leadId: string }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const items = useQuery(followUpsQuery(leadId)).data ?? [];
  const now = useNow();
  const plan = useAction((body: { title: string; dueAtUtc: string }) => clientControl.planFollowUp(leadId, body), { refresh: [FOLLOW_UPS_KEY] });
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">{t.followUps}</h3>
      {plan.error && <Notice tone="danger">{plan.error}</Notice>}
      <form
        key={items.length}
        className="grid grid-cols-[1fr_auto] items-end gap-2"
        onSubmit={onFields<'title' | 'due'>(({ title, due }) => plan.run({ title, dueAtUtc: new Date(due).toISOString() }))}
      >
        <TextField name="title" className="col-span-2" label={t.followUpWhat} maxLength={200} required />
        <TextField name="due" type="datetime-local" dir="ltr" label={t.followUpWhen} min={toInput(now)} defaultValue={toInput(now + DAY)} required />
        <GlassButton type="submit" variant="glass" disabled={plan.busy}>{t.followUpAdd}</GlassButton>
      </form>
      {items.length === 0 ? <p className="text-xs text-ink-soft">{t.followUpsEmpty}</p> : <FollowUpList items={items} />}
    </section>
  );
}

/** What the signed-in employee planned, over all clients. Hidden while there is nothing. */
export function MyFollowUps({ linkTo }: { linkTo: (leadId: string) => string }) {
  const { locale } = useLocale();
  const items = useQuery(followUpsQuery()).data ?? [];
  if (items.length === 0) return null;
  return (
    <GlassCard>
      <h2 className="s-h2 mb-2">{clientControlCopy[locale].myFollowUps}</h2>
      <FollowUpList items={items} linkTo={linkTo} />
    </GlassCard>
  );
}

function FollowUpList({ items, linkTo }: { items: FollowUp[]; linkTo?: (leadId: string) => string }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const now = useNow();
  const refresh = [FOLLOW_UPS_KEY];
  const complete = useAction(clientControl.completeFollowUp, { refresh });
  const remove = useAction(clientControl.removeFollowUp, { refresh });
  const error = complete.error ?? remove.error;
  return (
    <>
      {error && <Notice tone="danger">{error}</Notice>}
      <ul className="divide-y divide-hairline">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block font-medium wrap-anywhere">{item.title}</span>
              <span className="s-sub">
                {linkTo && <Link to={linkTo(item.leadId)} className="underline underline-offset-4"><bdi>{item.customerFullName}</bdi></Link>}
                {linkTo && ' · '}
                {formatDate(item.dueAtUtc, locale)}
              </span>
            </span>
            {item.doneAtUtc ? (
              <StatusPill tone="success">{t.followUpDone}</StatusPill>
            ) : (
              <>
                {Date.parse(item.dueAtUtc) < now && <StatusPill tone="danger">{t.overdue}</StatusPill>}
                <GlassButton size="sm" variant="glass" disabled={complete.busy} onClick={() => complete.run(item.id)}>
                  <Check aria-hidden className="size-4" />
                  {t.followUpDone}
                </GlassButton>
                <GlassButton size="sm" variant="ghost" aria-label={`${t.followUpRemove}: ${item.title}`} disabled={remove.busy} onClick={() => remove.run(item.id)}>
                  <Trash2 aria-hidden className="size-4" />
                </GlassButton>
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

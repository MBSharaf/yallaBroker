import { useQuery } from '@tanstack/react-query';
import { companyControl, formatDate, type CommissionObjection } from '@yallabroker/core';
import { companyControlCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { MessageSquare } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { objectionsQuery } from './queries';

/** What the brokerage says is wrong with a commission, and what the developer answers. */
export function CommissionObjections({ recordId, isDeveloper }: { recordId: string; isDeveloper: boolean }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const query = objectionsQuery(recordId);
  const items = useQuery(query).data ?? [];
  const [open, setOpen] = useState(false);
  const send = useAction((text: string) => companyControl.object(recordId, text), { done: t.objectSent, refresh: [query.queryKey], onDone: () => setOpen(false) });
  const mayObject = !isDeveloper && !items.some(({ reply }) => reply === null);
  if (items.length === 0 && !mayObject) return null;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">{t.objections}</h3>
      {items.map((item) => <ObjectionCard key={item.id} item={item} isDeveloper={isDeveloper} refresh={query.queryKey} />)}
      {mayObject && (
        <div>
          <GlassButton type="button" variant="glass" size="sm" onClick={() => setOpen(true)}>
            <MessageSquare aria-hidden className="size-4" />
            {t.object}
          </GlassButton>
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} closeLabel={t.close} title={t.object} description={t.objectText}>
        <form className="flex flex-col gap-5" onSubmit={onFields<'text'>(({ text }) => send.run(text))}>
          {send.error && <Notice tone="danger">{send.error}</Notice>}
          <TextBox label={t.objectWhat} rows={4} />
          <GlassButton type="submit" disabled={send.busy}>{t.objectSend}</GlassButton>
        </form>
      </Modal>
    </section>
  );
}

function TextBox({ label, rows }: { label: string; rows: number }) {
  return (
    <label className="grid gap-1.5 text-sm text-ink-soft">
      {label}
      <textarea name="text" required minLength={5} maxLength={1000} rows={rows} className="rounded-panel border border-hairline bg-surface px-3.5 py-2.5 text-sm text-ink" />
    </label>
  );
}

function ObjectionCard({ item, isDeveloper, refresh }: { item: CommissionObjection; isDeveloper: boolean; refresh: readonly unknown[] }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const { can } = usePermissions();
  const answer = useAction((text: string) => companyControl.answerObjection(item.id, text), { done: t.answerSent, refresh: [refresh] });
  return (
    <div className="flex flex-col gap-3 rounded-panel border border-hairline bg-canvas p-4 text-sm">
      <div>
        <p className="s-sub"><bdi>{item.openedByName}</bdi> · {formatDate(item.createdAtUtc, locale)}</p>
        <p className="wrap-anywhere">{item.message}</p>
      </div>
      {item.reply !== null ? (
        <div className="border-s-2 border-emerald-deep ps-3">
          <p className="s-sub"><bdi>{item.repliedByName}</bdi>{item.repliedAtUtc && ` · ${formatDate(item.repliedAtUtc, locale)}`}</p>
          <p className="wrap-anywhere">{item.reply}</p>
        </div>
      ) : isDeveloper && can('commissions.approve') ? (
        <form className="flex flex-col gap-3" onSubmit={onFields<'text'>(({ text }) => answer.run(text))}>
          {answer.error && <Notice tone="danger">{answer.error}</Notice>}
          <TextBox label={t.answer} rows={3} />
          <div><GlassButton type="submit" size="sm" disabled={answer.busy}>{t.answerSend}</GlassButton></div>
        </form>
      ) : (
        <div><StatusPill tone="lime">{t.answerWaiting}</StatusPill></div>
      )}
    </div>
  );
}

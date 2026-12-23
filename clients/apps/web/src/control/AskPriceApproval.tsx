import { companyControl, type Unit } from '@yallabroker/core';
import { companyControlCopy } from '@yallabroker/core/copy';
import { GlassButton, Notice, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { useAction } from '../session/useAction';
import { APPROVALS_KEY } from './queries';

export const NEEDS_APPROVAL = 'PRICE_NEEDS_APPROVAL';

/** Shown instead of an error when the server says that a manager must agree to the price. */
export function AskPriceApproval({ unit, price }: { unit: Unit; price: number }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const ask = useAction(() => companyControl.askPriceApproval(unit.id, { price, note: note.trim() || undefined }), { refresh: [APPROVALS_KEY], onDone: () => setSent(true) });
  if (sent) return <Notice tone="success">{t.priceAsked}</Notice>;
  return (
    <div className="flex flex-col gap-3">
      <Notice tone="gold">{t.priceAskText}</Notice>
      {ask.error && <Notice tone="danger">{ask.error}</Notice>}
      <TextField label={t.priceAskNote} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
      <div><GlassButton type="button" size="sm" disabled={ask.busy} onClick={() => ask.run()}>{t.priceAsk}</GlassButton></div>
    </div>
  );
}

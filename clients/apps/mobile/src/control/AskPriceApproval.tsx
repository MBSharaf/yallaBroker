import { companyControl } from '@yallabroker/core';
import { companyControlCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { APPROVALS_KEY } from './queries';

/** Shown instead of an error when the server says that a manager must agree to the price. */
export function AskPriceApproval({ unitId, price }: { unitId: string; price: number }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);
  const ask = useAction(() => companyControl.askPriceApproval(unitId, { price, note: note.trim() || undefined }), { refresh: [APPROVALS_KEY], onDone: () => setSent(true) });
  if (sent) return <Notice tone="success">{t.priceAsked}</Notice>;
  return (
    <>
      <Notice tone="gold">{t.priceAskText}</Notice>
      {ask.error && <Notice tone="danger">{ask.error}</Notice>}
      <Field label={t.priceAskNote} value={note} onChangeText={setNote} maxLength={500} />
      <Button label={t.priceAsk} busy={ask.busy} onPress={() => ask.run()} />
    </>
  );
}

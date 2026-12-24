import { formatDate } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { useLocale } from '../session/locale';
import { Pill } from './Pill';

/** When the developer should answer a client or a deal. Nothing once they did. */
export function AnswerTime({ dueAtUtc, isDeveloper }: { dueAtUtc?: string | null; isDeveloper: boolean }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const [openedAt] = useState(Date.now);
  if (!dueAtUtc) return null;
  const isLate = Date.parse(dueAtUtc) < openedAt;
  return <Pill tone={isLate ? 'danger' : 'gold'} label={isLate ? t.late : (isDeveloper ? t.yourAnswerBefore : t.answerBefore)(formatDate(dueAtUtc, locale))} />;
}

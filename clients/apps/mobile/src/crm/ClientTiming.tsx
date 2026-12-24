import { formatDay, LeadStatus, type LeadSummary } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { useLocale } from '../session/locale';
import { AnswerTime } from '../ui/AnswerTime';
import { Pill } from '../ui/Pill';

/** How long the client is protected, and when the developer should answer. */
export function ClientTiming({ lead, isDeveloper }: { lead: LeadSummary; isDeveloper: boolean }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const [openedAt] = useState(Date.now);
  const { protectedUntilUtc } = lead;
  const waits = lead.status === LeadStatus.Pending || lead.status === LeadStatus.UnderReview;
  const day = protectedUntilUtc && Date.parse(protectedUntilUtc) > openedAt ? formatDay(protectedUntilUtc, locale) : null;
  return (
    <>
      {waits && <AnswerTime dueAtUtc={lead.responseDueAtUtc} isDeveloper={isDeveloper} />}
      {day && <Pill tone="success" label={isDeveloper ? t.protectedFor(lead.brokerageName, day) : t.protectedUntil(day)} />}
    </>
  );
}

import { formatDate, formatDay, LeadStatus, type LeadSummary } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { StatusPill, useLocale } from '@yallabroker/ui';
import { useNow } from '../session/useNow';

/** How long the client is protected, and when the developer should answer. */
export function ClientTiming({ lead, isDeveloper = false }: { lead: LeadSummary; isDeveloper?: boolean }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const now = useNow();
  const { protectedUntilUtc } = lead;
  const waits = lead.status === LeadStatus.Pending || lead.status === LeadStatus.UnderReview;
  const responseDueAtUtc = waits ? lead.responseDueAtUtc : null;
  if (!protectedUntilUtc && !responseDueAtUtc) return null;
  const isLate = responseDueAtUtc ? Date.parse(responseDueAtUtc) < now : false;
  return (
    <div className="s-chips">
      {responseDueAtUtc && (
        <StatusPill tone={isLate ? 'danger' : 'lime'}>
          {isLate ? t.late : (isDeveloper ? t.yourAnswerBefore : t.answerBefore)(formatDate(responseDueAtUtc, locale))}
        </StatusPill>
      )}
      {protectedUntilUtc && Date.parse(protectedUntilUtc) > now && (
        <StatusPill tone="success">
          {isDeveloper ? t.protectedFor(lead.brokerageName, formatDay(protectedUntilUtc, locale)) : t.protectedUntil(formatDay(protectedUntilUtc, locale))}
        </StatusPill>
      )}
    </div>
  );
}

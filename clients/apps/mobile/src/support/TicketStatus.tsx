import { SupportTicketStatus, type SupportTicketStatusValue } from '@yallabroker/core';
import { supportCopy } from '@yallabroker/core/copy';
import { useLocale } from '../session/locale';
import { Pill } from '../ui/Pill';

const TONE = { [SupportTicketStatus.Open]: 'gold', [SupportTicketStatus.Answered]: 'lime', [SupportTicketStatus.Solved]: 'success' } as const;

export function TicketStatus({ status }: { status: SupportTicketStatusValue }) {
  const { locale } = useLocale();
  return <Pill tone={TONE[status]} label={supportCopy[locale].statuses[status] ?? ''} />;
}

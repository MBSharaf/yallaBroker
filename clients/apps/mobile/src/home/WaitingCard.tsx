import { useQuery } from '@tanstack/react-query';
import { crmApi, LeadStatus, PriceApprovalStatus, UnitHoldStatus } from '@yallabroker/core';
import { companyControlCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useWaitingChats } from '../chat/useWaitingChats';
import { approvalsQuery, CRM_KEY, holdsQuery } from '../control/queries';
import { useLocale, useTr } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { Card } from '../ui/Card';
import { Pill } from '../ui/Pill';
import { Row } from '../ui/Row';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { WaitingChatRows } from './WaitingChatRows';

/** The things that stop a broker until somebody answers. */
export function WaitingCard() {
  const { locale } = useLocale();
  const tr = useTr();
  const { can } = usePermissions();
  const { chats } = useWaitingChats();
  const leads = useQuery({ queryKey: [...CRM_KEY, 'waiting-leads'], queryFn: () => crmApi.listLeads({ status: LeadStatus.Pending, pageSize: 1 }), enabled: can('leads.view') });
  const holds = useQuery({ ...holdsQuery, enabled: can('units.view') });
  const approvals = useQuery({ ...approvalsQuery, enabled: can('units.price.approve') });
  const sources = [leads, holds, approvals];
  const rows = [
    { count: leads.data?.totalCount ?? 0, title: tr('New clients', 'عملاء جداد'), text: tr('Answer within 24 hours', 'رد عليهم خلال 24 ساعة'), to: '/pipeline' as const },
    { count: holds.data?.filter(({ status }) => status === UnitHoldStatus.Requested).length ?? 0, title: tr('Hold requests', 'طلبات حجز وحدات'), text: tr('Brokers wait for you', 'بروكرز مستنيين ردك'), to: '/holds' as const },
    { count: approvals.data?.filter(({ status }) => status === PriceApprovalStatus.Waiting).length ?? 0, title: tr('Price approvals', 'موافقات أسعار'), text: companyControlCopy[locale].approvalStatuses[1], to: '/price-approvals' as const },
  ].filter(({ count }) => count > 0);
  // "Nothing waits" is a promise, so it needs every answer first.
  const note = sources.some(({ data, isError }) => isError && data === undefined)
    ? tr('We could not check everything. Pull down to try again.', 'معرفناش نراجع كل حاجة. اسحب لتحت وجرّب تاني.')
    : sources.some(({ isLoading }) => isLoading)
      ? tr('Checking…', 'بنراجع…')
      : chats.length + rows.length === 0 && tr('Nothing waits for you now.', 'مفيش حاجة مستنياك دلوقتي.');
  return (
    <Card style={{ gap: 4 }}>
      <Txt look="heading">{tr('Waiting for you', 'مستنيين ردك')}</Txt>
      {note && <Txt look="small" color={colors.slate600}>{note}</Txt>}
      <WaitingChatRows chats={chats} />
      {rows.map(({ count, title, text, to }) => <Row key={to} title={title} lines={[text]} end={<Pill tone="lime" label={String(count)} />} accessibilityLabel={`${title}: ${count}`} onPress={() => router.push(to)} />)}
    </Card>
  );
}

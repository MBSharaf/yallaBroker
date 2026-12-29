import { useQuery } from '@tanstack/react-query';
import { CompanyType, crmApi, DealStatus, formatMoney, type DealStatusValue, type DealSummary } from '@yallabroker/core';
import { crmCopy } from '@yallabroker/core/copy';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { CRM_KEY } from '../../../control/queries';
import { ReasonSheet } from '../../../control/ReasonSheet';
import { HistoryCard } from '../../../crm/HistoryCard';
import { NotesCard } from '../../../crm/NotesCard';
import { dealTone } from '../../../crm/tones';
import { useLocale } from '../../../session/locale';
import { usePermissions } from '../../../session/permissions';
import { useCurrentUser } from '../../../session/session';
import { useAction } from '../../../session/useAction';
import { AnswerTime } from '../../../ui/AnswerTime';
import { Button } from '../../../ui/Button';
import { Card } from '../../../ui/Card';
import { Notice, Pill } from '../../../ui/Pill';
import { QueryView, Screen } from '../../../ui/Screen';
import { colors } from '../../../ui/theme';
import { Txt } from '../../../ui/Txt';

const STAGES: DealStatusValue[] = [DealStatus.Accepted, DealStatus.Contacted, DealStatus.Viewing, DealStatus.Negotiation, DealStatus.Reserved, DealStatus.Contracted, DealStatus.Sold];
const ENDED: DealStatusValue[] = [DealStatus.Lost, DealStatus.Rejected, DealStatus.Sold];

export default function MobileDealDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const user = useCurrentUser();
  const { can } = usePermissions();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;
  const detail = useQuery({ queryKey: [...CRM_KEY, 'deal', id], queryFn: () => crmApi.getDeal(id), enabled: id !== '', staleTime: 0 });
  return (
    <Screen title={detail.data?.summary.customerFullName ?? t.developerCrm.dealsTitle} subtitle={detail.data?.summary.dealReference} onRefresh={detail.refetch} refreshing={detail.isRefetching}>
      <QueryView query={detail} shape="page">
        {({ summary, notes, history }) => (
          <>
            <Card hero>
              <Pill tone={dealTone(summary.status)} label={t.dealStatuses[summary.status] ?? ''} />
              <Txt look="title" accessibilityRole="text">{formatMoney(summary.dealValue, locale)}</Txt>
              <Txt look="small" color={colors.slate600}>{[isDeveloper ? summary.brokerageName : summary.developerName, summary.projectName, summary.unitCode].filter(Boolean).join(' · ')}</Txt>
              <AnswerTime dueAtUtc={summary.responseDueAtUtc} isDeveloper={isDeveloper} />
            </Card>
            {isDeveloper && can('deals.status.manage') && <Stages key={summary.rowVersion} deal={summary} />}
            <NotesCard notes={notes} isDeveloper={isDeveloper} onAdd={(note) => crmApi.addDealNote(id, note)} />
            <HistoryCard items={history} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** Moves the deal on. A deal that stops needs a reason, and its unit goes back on sale. */
function Stages({ deal }: { deal: DealSummary }) {
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const [stopping, setStopping] = useState<DealStatusValue>();
  const move = useAction((body: { targetStatus: DealStatusValue; reason: string | null }) => crmApi.transitionDealStatus(deal.id, { ...body, rowVersion: deal.rowVersion }), {
    refresh: [CRM_KEY],
    onDone: () => setStopping(undefined),
  });
  // An offer that waits for its first answer is refused. A running deal is lost.
  const stop = deal.responseDueAtUtc ? DealStatus.Rejected : DealStatus.Lost;
  return (
    <Card>
      <Txt look="heading">{t.developerCrm.actions.changeStage}</Txt>
      <Txt look="small" color={colors.slate600}>{t.developerCrm.unitLockNotice}</Txt>
      {move.error && stopping === undefined && <Notice tone="danger">{move.error}</Notice>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {STAGES.map((stage) => (
          <Button key={stage} small selected={stage === deal.status} variant={stage === deal.status ? 'primary' : 'glass'} disabled={move.busy} label={t.dealStatuses[stage] ?? ''} onPress={() => stage !== deal.status && move.run({ targetStatus: stage, reason: null })} />
        ))}
        {!ENDED.includes(deal.status) && <Button small variant="danger" disabled={move.busy} label={stop === DealStatus.Rejected ? t.developerCrm.actions.reject : (t.dealStatuses[stop] ?? '')} onPress={() => setStopping(stop)} />}
      </View>
      {stopping !== undefined && (
        <ReasonSheet
          title={t.dealStatuses[stopping] ?? ''}
          label={t.developerCrm.actions.reasonPlaceholder}
          confirm={stopping === DealStatus.Rejected ? t.developerCrm.actions.reject : (t.dealStatuses[stopping] ?? '')}
          maxLength={1000}
          busy={move.busy}
          error={move.error}
          onClose={() => setStopping(undefined)}
          onConfirm={(reason) => move.run({ targetStatus: stopping, reason })}
        />
      )}
    </Card>
  );
}

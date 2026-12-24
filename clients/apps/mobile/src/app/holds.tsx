import { useQuery } from '@tanstack/react-query';
import { clientControl, CompanyType, formatDate, UnitHoldStatus, type UnitHold } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import Clock from 'lucide-react-native/icons/clock';
import { useState } from 'react';
import { View } from 'react-native';
import { HOLDS_KEY, holdsQuery } from '../control/queries';
import { ReasonSheet } from '../control/ReasonSheet';
import { DEVELOPER_KEY } from '../developer/queries';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useCurrentUser } from '../session/session';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Empty } from '../ui/Empty';
import { Grid } from '../ui/Grid';
import { Notice, Pill, type Tone } from '../ui/Pill';
import { QueryView, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

const TONES: Record<UnitHold['status'], Tone> = { 1: 'lime', 2: 'success', 3: 'danger', 4: 'neutral', 5: 'neutral', 6: 'gold' };
const isOpen = ({ status }: UnitHold) => status === UnitHoldStatus.Requested || status === UnitHoldStatus.Active;

/** Hold requests on units: the developer answers them, the brokerage follows its own. */
export default function HoldsScreen() {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const isDeveloper = useCurrentUser().data?.companyType === CompanyType.Developer;
  const holds = useQuery(holdsQuery);
  return (
    <Screen wide title={t.holds} onRefresh={holds.refetch} refreshing={holds.isRefetching}>
      <QueryView query={holds}>
        {(items) =>
          items.length === 0 ? (
            <Empty icon={Clock} title={isDeveloper ? t.holdsEmptyDeveloper : t.holdsEmptyBrokerage} text={isDeveloper ? t.holdsEmptyDeveloperText : t.holdsEmptyBrokerageText}>
              {!isDeveloper && <Button small label={t.goToMarket} onPress={() => router.push('/marketplace')} />}
            </Empty>
          ) : (
            [true, false].map((open) => {
              const shown = items.filter((hold) => isOpen(hold) === open);
              return shown.length === 0 ? null : (
                <View key={String(open)} style={{ gap: 10 }}>
                  <Txt look="heading">{open ? t.holdsOpen : t.holdsClosed}</Txt>
                  <Grid>{shown.map((hold) => <HoldCard key={hold.id} hold={hold} isDeveloper={isDeveloper} />)}</Grid>
                </View>
              );
            })
          )
        }
      </QueryView>
    </Screen>
  );
}

function HoldCard({ hold, isDeveloper }: { hold: UnitHold; isDeveloper: boolean }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const { can } = usePermissions();
  const [refusing, setRefusing] = useState(false);
  // An approved or ended hold also changes the unit, which many screens show.
  const refresh = [HOLDS_KEY, [...DEVELOPER_KEY], ['marketplace']];
  const decide = useAction((body: { approve: boolean; reason?: string }) => clientControl.decideHold(hold.id, body), { refresh, onDone: () => setRefusing(false) });
  const release = useAction(() => clientControl.releaseHold(hold.id), { refresh });
  const waits = hold.status === UnitHoldStatus.Requested;
  const mayAct = isOpen(hold) && can(isDeveloper ? 'units.status.edit' : 'pipeline.leads.create');
  const error = refusing ? undefined : (decide.error ?? release.error);
  return (
    <Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Pill tone={TONES[hold.status]} label={t.holdStatuses[hold.status]} />
        <Pill label={t.hours(hold.hours)} />
      </View>
      <View>
        <Txt look="heading" code>{hold.unitCode}</Txt>
        <Txt look="small" color={colors.slate600}>{hold.projectName}</Txt>
      </View>
      <Txt look="small">{t.holdBy(hold.requestedByName, isDeveloper ? hold.brokerageName : hold.developerName)}</Txt>
      {hold.customerFullName && <Txt look="small">{t.holdFor(hold.customerFullName)}</Txt>}
      {hold.note && <Txt look="small" color={colors.slate600}>{hold.note}</Txt>}
      {hold.decisionReason && <Notice tone="danger">{hold.decisionReason}</Notice>}
      {hold.status === UnitHoldStatus.Active && hold.endsAtUtc && <Txt look="small" bold>{t.holdEnds(formatDate(hold.endsAtUtc, locale))}</Txt>}
      {error && <Notice tone="danger">{error}</Notice>}
      {mayAct && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {isDeveloper && waits ? (
            <>
              <Button small label={t.holdApprove} accessibilityLabel={`${t.holdApprove}: ${hold.unitCode}`} busy={decide.busy} onPress={() => decide.run({ approve: true })} />
              <Button small variant="danger" label={t.holdRefuse} accessibilityLabel={`${t.holdRefuse}: ${hold.unitCode}`} onPress={() => setRefusing(true)} />
            </>
          ) : (
            <Button small variant="glass" label={waits ? t.holdCancel : t.holdRelease} busy={release.busy} onPress={() => release.run()} />
          )}
        </View>
      )}
      {refusing && (
        <ReasonSheet title={t.holdRefuseTitle} label={t.holdReason} confirm={t.holdRefuse} maxLength={300} busy={decide.busy} error={decide.error} onClose={() => setRefusing(false)} onConfirm={(reason) => decide.run({ approve: false, reason })} />
      )}
    </Card>
  );
}

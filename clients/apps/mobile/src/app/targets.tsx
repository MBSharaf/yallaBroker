import { useQuery } from '@tanstack/react-query';
import { companyControl, CompanyType, formatMoney, TargetSubject, type SalesTarget } from '@yallabroker/core';
import { companyControlCopy } from '@yallabroker/core/copy';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Plus from 'lucide-react-native/icons/plus';
import Target from 'lucide-react-native/icons/target';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { useState } from 'react';
import { View } from 'react-native';
import { TARGETS_KEY, targetsQuery } from '../control/queries';
import { TargetSheet } from '../control/TargetSheet';
import { useLocale, useTr } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useCurrentUser } from '../session/session';
import { useAction } from '../session/useAction';
import { Button, IconButton } from '../ui/Button';
import { Card } from '../ui/Card';
import { Empty } from '../ui/Empty';
import { Meter } from '../ui/Facts';
import { Grid } from '../ui/Grid';
import { Notice, Pill } from '../ui/Pill';
import { QueryView, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

const thisMonth = () => `${new Date().toISOString().slice(0, 7)}-01`;

/** The first day of the month that is `step` months away, as yyyy-mm-dd. */
export function moveMonth(month: string, step: number) {
  const date = new Date(`${month}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + step);
  return date.toISOString().slice(0, 10);
}

/** Monthly sales targets of employees, and for a developer also of brokerages. */
export default function TargetsScreen() {
  const { locale, rtl } = useLocale();
  const tr = useTr();
  const t = companyControlCopy[locale];
  const isDeveloper = useCurrentUser().data?.companyType === CompanyType.Developer;
  const { can } = usePermissions();
  const mayEdit = can('team.edit');
  const [month, setMonth] = useState(thisMonth);
  const [adding, setAdding] = useState(false);
  const targets = useQuery(targetsQuery(month));
  const name = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}T00:00:00Z`));
  return (
    <Screen wide title={tr('Targets', 'الأهداف')} subtitle={t.targetText} onRefresh={targets.refetch} refreshing={targets.isRefetching}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <IconButton icon={rtl ? ChevronRight : ChevronLeft} label={tr('Previous month', 'الشهر اللي قبله')} onPress={() => setMonth(moveMonth(month, -1))} />
        <Txt bold>{name}</Txt>
        <IconButton icon={rtl ? ChevronLeft : ChevronRight} label={tr('Next month', 'الشهر اللي بعده')} onPress={() => setMonth(moveMonth(month, 1))} />
      </Card>
      {mayEdit && <Button icon={Plus} label={t.targetAdd} onPress={() => setAdding(true)} />}
      <QueryView query={targets}>
        {(items) =>
          items.length === 0 ? (
            <Empty icon={Target} title={t.targetsEmpty} text={t.targetsEmptyText} />
          ) : (
            Object.values(TargetSubject).map((subject) => {
              const shown = items.filter((item) => item.subject === subject);
              return shown.length === 0 ? null : (
                <View key={subject} style={{ gap: 10 }}>
                  <Txt look="heading">{t.targetSubjects[subject]}</Txt>
                  <Grid>{shown.map((item) => <TargetCard key={item.id} target={item} mayEdit={mayEdit} />)}</Grid>
                </View>
              );
            })
          )
        }
      </QueryView>
      {adding && <TargetSheet month={month} isDeveloper={isDeveloper} onClose={() => setAdding(false)} />}
    </Screen>
  );
}

function TargetCard({ target, mayEdit }: { target: SalesTarget; mayEdit: boolean }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const remove = useAction(() => companyControl.removeTarget(target.id), { refresh: [TARGETS_KEY] });
  const parts = [
    ...(target.deals > 0 ? [{ key: 'deals', text: t.targetProgress(target.dealsDone, target.deals), percent: (target.dealsDone / target.deals) * 100 }] : []),
    ...(target.salesValue > 0 ? [{ key: 'sales', text: `${formatMoney(target.salesDone, locale, true)} / ${formatMoney(target.salesValue, locale, true)}`, percent: (target.salesDone / target.salesValue) * 100 }] : []),
  ];
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Txt look="heading" style={{ flex: 1 }}>{target.subjectName}</Txt>
        {parts.every(({ percent }) => percent >= 100) && <Pill tone="success" label={t.targetReached} />}
        {mayEdit && <IconButton icon={Trash2} color={colors.danger} label={`${t.targetRemove}: ${target.subjectName}`} disabled={remove.busy} onPress={() => remove.run()} />}
      </View>
      {remove.error && <Notice tone="danger">{remove.error}</Notice>}
      {parts.map(({ key, text, percent }) => (
        <View key={key} style={{ gap: 5 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            <Txt look="small" style={{ flex: 1 }}>{text}</Txt>
            <Txt look="small" bold>{Math.floor(percent)}%</Txt>
          </View>
          <Meter percent={percent} />
        </View>
      ))}
    </Card>
  );
}

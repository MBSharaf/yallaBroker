import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { companyControl, formatDate, LOG_AREAS, type CompanyLogItem, type LogArea } from '@yallabroker/core';
import { companyControlCopy, companyLogValues } from '@yallabroker/core/copy';
import ScrollText from 'lucide-react-native/icons/scroll-text';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale, useTr } from '../session/locale';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Choices } from '../ui/Choices';
import { Empty } from '../ui/Empty';
import { Pill } from '../ui/Pill';
import { QueryView, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

/** Who changed what in the company. Nobody can edit it. */
export default function CompanyLogScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const t = companyControlCopy[locale];
  const [area, setArea] = useState<LogArea | 'all'>('all');
  const [page, setPage] = useState(1);
  const log = useQuery({ queryKey: ['team', 'company-log', area, page], queryFn: () => companyControl.log(page, area === 'all' ? undefined : area), placeholderData: keepPreviousData });
  return (
    <Screen title={tr('Company log', 'سجل الشركة')} subtitle={t.logText} onRefresh={log.refetch} refreshing={log.isRefetching}>
      <Choices
        line
        label={tr('Section', 'القسم')}
        value={area}
        options={[{ value: 'all' as const, label: t.logAll }, ...LOG_AREAS.map((value) => ({ value, label: t.logAreas[value] }))]}
        onChange={(next) => {
          setArea(next);
          setPage(1);
        }}
      />
      <QueryView query={log}>
        {({ items, pageSize, totalCount }) =>
          items.length === 0 ? (
            <Empty icon={ScrollText} title={t.logEmpty} text={t.logEmptyText} />
          ) : (
            <Card style={{ gap: 0 }}>
              {items.map((item) => <LogRow key={item.id} item={item} />)}
              <View style={{ flexDirection: 'row', gap: 8, paddingTop: 12 }}>
                {page > 1 && <Button small variant="glass" label={t.logNewer} onPress={() => setPage(page - 1)} />}
                {page * pageSize < totalCount && <Button small variant="glass" label={t.logOlder} onPress={() => setPage(page + 1)} />}
              </View>
            </Card>
          )
        }
      </QueryView>
    </Screen>
  );
}

function LogRow({ item }: { item: CompanyLogItem }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const before = companyLogValues(item.before, item, locale);
  const after = companyLogValues(item.after, item, locale);
  return (
    <View style={{ gap: 3, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 11 }}>
      <Txt look="small" bold>{item.actorName ?? t.logSystem}</Txt>
      <Txt look="small">{t.logActions[item.action] ?? item.action.toLowerCase().replaceAll('_', ' ')}</Txt>
      {item.refused && <Pill tone="danger" label={t.logRefused} />}
      {before !== '' && <Txt look="small" color={colors.slate600}>{t.logBefore}: {before}</Txt>}
      {after !== '' && <Txt look="small" color={colors.slate600}>{t.logAfter}: {after}</Txt>}
      <Txt look="small" color={colors.slate500}>{formatDate(item.timestampUtc, locale)}</Txt>
    </View>
  );
}

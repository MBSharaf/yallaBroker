import { useInfiniteQuery } from '@tanstack/react-query';
import { catalog, errorMessage, formatMoney, type Project, type Unit } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocale, useTr } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Grid } from '../ui/Grid';
import { Photo } from '../ui/Photo';
import { Notice } from '../ui/Pill';
import { Skeleton } from '../ui/Skeleton';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { UnitStatusPill, VisibilityPill } from './pills';
import { DEVELOPER_KEY } from './queries';

const PAGE_SIZE = 25;

/** The units of a project, with a search by code. */
export function UnitsList({ project }: { project: Project }) {
  const { locale } = useLocale();
  const tr = useTr();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const [search, setSearch] = useState('');
  const units = useInfiniteQuery({
    queryKey: [...DEVELOPER_KEY, 'units', project.id, search],
    queryFn: ({ pageParam }) => catalog.units({ projectId: project.id, search, page: pageParam, pageSize: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
  });
  const items = units.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Txt look="heading">{t.units}</Txt>
        {can('units.create') && <Button small variant="glass" label={t.newUnit} onPress={() => router.push({ pathname: '/unit-form', params: { projectId: project.id } })} />}
      </View>
      <Field code label={t.search} defaultValue={search} returnKeyType="search" onSubmitEditing={(event) => setSearch(event.nativeEvent.text.trim())} />
      {units.isPending && <Skeleton shape="list" />}
      {units.isError && (
        <>
          <Notice tone="danger">{errorMessage(units.error, locale)}</Notice>
          <Button variant="glass" label={tr('Try again', 'حاول تاني')} onPress={() => void units.refetch()} />
        </>
      )}
      {units.isSuccess && items.length === 0 && <Txt color={colors.slate600}>{t.noUnits}</Txt>}
      <Grid>{items.map((unit) => <UnitRow key={unit.id} unit={unit} projectPhoto={project.coverImageUrl} />)}</Grid>
      {units.hasNextPage && <Button variant="glass" label={t.next} busy={units.isFetchingNextPage} onPress={() => void units.fetchNextPage()} />}
    </>
  );
}

function UnitRow({ unit, projectPhoto }: { unit: Unit; projectPhoto: string | null }) {
  const { locale } = useLocale();
  const tr = useTr();
  const t = catalogCopy[locale];
  const borrowed = !unit.coverImageUrl && projectPhoto !== null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t.manage}: ${unit.code}`} onPress={() => router.push(`/unit/${unit.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <Card style={{ flexDirection: 'row', gap: 12, padding: 10 }}>
        <Photo url={unit.coverImageUrl ?? projectPhoto} label="" style={{ width: 92, aspectRatio: 1, borderRadius: 15 }} />
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <Txt code bold>{unit.code}</Txt>
            <UnitStatusPill status={unit.status} />
          </View>
          <Txt bold>{formatMoney(unit.price, locale, true)}</Txt>
          <Txt look="small" color={colors.slate600}>{t.unitTypes[unit.type]} · {unit.areaSqm} {t.sqm}</Txt>
          {borrowed && <Txt look="small" color={colors.slate500}>{tr('Photo of the project', 'الصورة للمشروع')}</Txt>}
          <VisibilityPill item={unit} />
        </View>
      </Card>
    </Pressable>
  );
}

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { catalog, formatMoney, ProjectStatus, type Project } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import FileSpreadsheet from 'lucide-react-native/icons/file-spreadsheet';
import Share2 from 'lucide-react-native/icons/share-2';
import { useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { ProjectStatusPill, UnitStatusPill, VisibilityPill } from '../../developer/pills';
import { DEVELOPER_KEY } from '../../developer/queries';
import { VisibilityCard } from '../../developer/VisibilityCard';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Field } from '../../ui/Field';
import { Notice } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const PAGE_SIZE = 25;

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const project = useQuery({ queryKey: [...DEVELOPER_KEY, 'project', id], queryFn: () => catalog.project(id) });
  return (
    <Screen title={project.data?.name ?? ''} subtitle={project.data && `${project.data.district} · ${project.data.city}`} onRefresh={project.refetch} refreshing={project.isRefetching}>
      <QueryView query={project}>
        {(data) => (
          <>
            <Actions project={data} />
            <VisibilityCard key={data.rowVersion} item={data} onSave={(mode, hours) => catalog.setProjectVisibility(id, mode, hours)} />
            <Units projectId={id} />
          </>
        )}
      </QueryView>
      <Button variant="glass" label={catalogCopy[locale].close} onPress={() => router.back()} />
    </Screen>
  );
}

function Actions({ project }: { project: Project }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const published = project.status === ProjectStatus.Published;
  const setStatus = useAction((status: number) => catalog.setProjectStatus(project.id, status), { refresh: [DEVELOPER_KEY] });
  const share = useAction(() => catalog.whatsApp(project.id, locale), { onDone: ({ text }) => void Share.share({ message: text }) });
  const error = setStatus.error ?? share.error;
  return (
    <Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <ProjectStatusPill status={project.status} />
        <VisibilityPill item={project} />
      </View>
      {error && <Notice tone="danger">{error}</Notice>}
      {can('projects.publish') && (
        <Button
          variant={published ? 'glass' : 'primary'}
          label={published ? t.archive : t.publish}
          busy={setStatus.busy}
          onPress={() => setStatus.run(published ? ProjectStatus.Archived : ProjectStatus.Published)}
        />
      )}
      {can('units.import_ai') && <Button icon={FileSpreadsheet} label={t.import.button} onPress={() => router.push(`/import/${project.id}`)} />}
      {can('posts.whatsapp_broadcast') && <Button variant="glass" icon={Share2} label={t.whatsApp.button} busy={share.busy} onPress={() => share.run()} />}
      {can('projects.edit') && <Button variant="glass" label={t.edit} onPress={() => router.push({ pathname: '/project-form', params: { id: project.id } })} />}
    </Card>
  );
}

function Units({ projectId }: { projectId: string }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const [search, setSearch] = useState('');
  const units = useInfiniteQuery({
    queryKey: [...DEVELOPER_KEY, 'units', projectId, search],
    queryFn: ({ pageParam }) => catalog.units({ projectId, search, page: pageParam, pageSize: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
  });
  const items = units.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Txt look="heading">{t.units}</Txt>
        {can('units.create') && <Button small variant="glass" label={t.newUnit} onPress={() => router.push({ pathname: '/unit-form', params: { projectId } })} />}
      </View>
      <Field code label={t.search} defaultValue={search} returnKeyType="search" onSubmitEditing={(event) => setSearch(event.nativeEvent.text.trim())} />
      {units.isSuccess && items.length === 0 && <Txt color={colors.slate600}>{t.noUnits}</Txt>}
      {items.map((unit) => (
        <Pressable key={unit.id} accessibilityRole="button" accessibilityLabel={`${t.manage}: ${unit.code}`} onPress={() => router.push(`/unit/${unit.id}`)}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Txt code bold>{unit.code}</Txt>
                <Txt look="small" color={colors.slate600}>{t.unitTypes[unit.type]} · {unit.areaSqm} {t.sqm}</Txt>
              </View>
              <Txt bold>{formatMoney(unit.price, locale, true)}</Txt>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <UnitStatusPill status={unit.status} />
              <VisibilityPill item={unit} />
            </View>
          </Card>
        </Pressable>
      ))}
      {units.hasNextPage && <Button variant="glass" label={t.next} busy={units.isFetchingNextPage} onPress={() => void units.fetchNextPage()} />}
    </>
  );
}

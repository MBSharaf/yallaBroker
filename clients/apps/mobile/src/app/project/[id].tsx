import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { catalog, CatalogAssetOwnerKind, formatMoney, ProjectStatus, type Project } from '@yallabroker/core';
import { catalogCopy, listingCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import Archive from 'lucide-react-native/icons/archive';
import FileSpreadsheet from 'lucide-react-native/icons/file-spreadsheet';
import Pencil from 'lucide-react-native/icons/pencil';
import Share2 from 'lucide-react-native/icons/share-2';
import { useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { PhotosCard } from '../../developer/PhotosCard';
import { ProjectStatusPill, UnitStatusPill, VisibilityPill } from '../../developer/pills';
import { DEVELOPER_KEY } from '../../developer/queries';
import { VisibilityCard } from '../../developer/VisibilityCard';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { ConfirmModal } from '../../ui/ConfirmModal';
import { Field } from '../../ui/Field';
import { Grid } from '../../ui/Grid';
import { Notice } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const PAGE_SIZE = 25;

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const project = useQuery({ queryKey: [...DEVELOPER_KEY, 'project', id], queryFn: () => catalog.project(id) });
  return (
    <Screen wide title={project.data?.name ?? ''} subtitle={project.data && `${project.data.district} · ${project.data.city}`} onRefresh={project.refetch} refreshing={project.isRefetching}>
      <QueryView query={project} shape="page">
        {(data) => (
          <>
            <Actions project={data} />
            <PhotosCard ownerKind={CatalogAssetOwnerKind.Project} ownerId={id} />
            <VisibilityCard key={data.rowVersion} item={data} onSave={(mode, hours) => catalog.setProjectVisibility(id, mode, hours)} />
            <Units projectId={id} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}

function Actions({ project }: { project: Project }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const published = project.status === ProjectStatus.Published;
  const [asking, setAsking] = useState(false);
  const setStatus = useAction((status: number) => catalog.setProjectStatus(project.id, status), { refresh: [DEVELOPER_KEY], onDone: () => setAsking(false) });
  const share = useAction(() => catalog.whatsApp(project.id, locale), { onDone: ({ text }) => void Share.share({ message: text }) });
  const error = setStatus.error ?? share.error;
  return (
    <Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <ProjectStatusPill status={project.status} />
        <VisibilityPill item={project} />
      </View>
      {error && <Notice tone="danger">{error}</Notice>}
      {!published && can('projects.publish') && <Button label={t.publish} busy={setStatus.busy} onPress={() => setStatus.run(ProjectStatus.Published)} />}
      {can('units.import_ai') && <Button variant={published ? 'primary' : 'glass'} icon={FileSpreadsheet} label={listingCopy[locale].upload} onPress={() => router.push(`/import/${project.id}`)} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {can('posts.whatsapp_broadcast') && <Button small variant="glass" icon={Share2} label={t.whatsApp.button} busy={share.busy} onPress={() => share.run()} />}
        {can('projects.edit') && <Button small variant="glass" icon={Pencil} label={t.edit} onPress={() => router.push({ pathname: '/project-form', params: { id: project.id } })} />}
        {published && can('projects.publish') && <Button small variant="glass" icon={Archive} label={t.archive} busy={setStatus.busy} onPress={() => setAsking(true)} />}
      </View>
      {asking && <ConfirmModal title={`${t.archive}: ${project.name}`} confirm={t.archive} cancel={t.cancel} busy={setStatus.busy} onClose={() => setAsking(false)} onConfirm={() => setStatus.run(ProjectStatus.Archived)} />}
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
      <Grid>{items.map((unit) => (
        <Pressable key={unit.id} accessibilityRole="button" accessibilityLabel={`${t.manage}: ${unit.code}`} onPress={() => router.push(`/unit/${unit.id}`)}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Txt code bold>{unit.code}</Txt>
                <Txt look="small" color={colors.slate600}>{t.unitTypes[unit.type]} · {unit.areaSqm} {t.sqm}</Txt>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Txt bold>{formatMoney(unit.price, locale, true)}</Txt>
                <UnitStatusPill status={unit.status} />
              </View>
            </View>
            <VisibilityPill item={unit} />
          </Card>
        </Pressable>
      ))}</Grid>
      {units.hasNextPage && <Button variant="glass" label={t.next} busy={units.isFetchingNextPage} onPress={() => void units.fetchNextPage()} />}
    </>
  );
}

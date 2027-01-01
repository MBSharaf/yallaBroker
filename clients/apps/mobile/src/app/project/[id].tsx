import { useQuery } from '@tanstack/react-query';
import { catalog, CatalogAssetOwnerKind, formatMoney, ProjectStatus, type Project } from '@yallabroker/core';
import { catalogCopy, listingCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import Archive from 'lucide-react-native/icons/archive';
import FileSpreadsheet from 'lucide-react-native/icons/file-spreadsheet';
import Pencil from 'lucide-react-native/icons/pencil';
import Share2 from 'lucide-react-native/icons/share-2';
import { useState } from 'react';
import { Share, View } from 'react-native';
import { PhotosCard } from '../../developer/PhotosCard';
import { ProjectStatusPill, VisibilityPill } from '../../developer/pills';
import { DEVELOPER_KEY } from '../../developer/queries';
import { UnitsList } from '../../developer/UnitsList';
import { VisibilityCard } from '../../developer/VisibilityCard';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { ConfirmModal } from '../../ui/ConfirmModal';
import { Notice } from '../../ui/Pill';
import { BigFigure, OnPhoto } from '../../ui/Scene';
import { QueryView, Screen } from '../../ui/Screen';

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const project = useQuery({ queryKey: [...DEVELOPER_KEY, 'project', id], queryFn: () => catalog.project(id) });
  return (
    <Screen wide scene={project.data?.coverImageUrl ?? null} title={project.data?.name ?? ''} subtitle={project.data && `${project.data.district} · ${project.data.city}`} onRefresh={project.refetch} refreshing={project.isRefetching}>
      <QueryView query={project} shape="photo">
        {(data) => (
          <>
            <Headline project={data} />
            <Actions project={data} />
            <PhotosCard ownerKind={CatalogAssetOwnerKind.Project} ownerId={id} />
            <VisibilityCard key={data.rowVersion} item={data} onSave={(mode, hours) => catalog.setProjectVisibility(id, mode, hours)} />
            <UnitsList project={data} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** What the cover photo of the project carries: its state and the lowest price. */
function Headline({ project }: { project: Project }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  return (
    <OnPhoto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <ProjectStatusPill status={project.status} />
        <VisibilityPill item={project} />
      </View>
      {project.fromPrice !== null && <BigFigure label={t.from} value={formatMoney(project.fromPrice, locale, true)} />}
    </OnPhoto>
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

import { useQuery } from '@tanstack/react-query';
import { catalog, formatMoney } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import Plus from 'lucide-react-native/icons/plus';
import { Pressable, View } from 'react-native';
import { ProjectStatusPill, VisibilityPill } from '../../developer/pills';
import { DEVELOPER_KEY } from '../../developer/queries';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Grid } from '../../ui/Grid';
import { Photo } from '../../ui/Photo';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function ProjectsScreen() {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const projects = useQuery({ queryKey: [...DEVELOPER_KEY, 'projects'], queryFn: catalog.projects });
  return (
    <Screen
      wide
      tab="main"
      title={t.projects}
      onRefresh={projects.refetch}
      refreshing={projects.isRefetching}
      action={can('projects.create') && <Button small icon={Plus} label={t.newProject} onPress={() => router.push('/project-form')} />}
    >
      <QueryView query={projects} shape="cards">
        {(items) =>
          items.length === 0 ? (
            <Txt color={colors.slate600}>{t.noProjects}</Txt>
          ) : (
            <Grid>{items.map((project) => (
              <Pressable key={project.id} accessibilityRole="button" accessibilityLabel={`${t.open}: ${project.name}`} onPress={() => router.push(`/project/${project.id}`)}>
                <Card style={{ padding: 12 }}>
                  <Photo url={project.coverImageUrl} label={project.name} />
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <ProjectStatusPill status={project.status} />
                    <VisibilityPill item={project} />
                  </View>
                  <Txt look="heading">{project.name}</Txt>
                  <Txt look="small" color={colors.slate600}>{project.district} · {project.city}</Txt>
                  <Txt bold>{project.fromPrice === null ? t.noPrice : `${t.from} ${formatMoney(project.fromPrice, locale, true)}`}</Txt>
                  <Txt look="small" color={colors.slate600}>{t.unitsAvailable(project.availableCount, project.unitCount)}</Txt>
                </Card>
              </Pressable>
            ))}</Grid>
          )
        }
      </QueryView>
    </Screen>
  );
}

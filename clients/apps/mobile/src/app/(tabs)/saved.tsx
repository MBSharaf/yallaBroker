import { useQuery } from '@tanstack/react-query';
import { marketplace } from '@yallabroker/core';
import { marketplaceCopy } from '@yallabroker/core/copy';
import { ProjectCard } from '../../market/ProjectCard';
import { UnitCard } from '../../market/UnitCard';
import { MARKET_KEY, useSavedIds } from '../../market/useMarket';
import { useLocale, useTr } from '../../session/locale';
import { Card } from '../../ui/Card';
import { Grid } from '../../ui/Grid';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function SavedTabScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const t = marketplaceCopy[locale];
  const saved = useQuery({ queryKey: [...MARKET_KEY, 'saved'], queryFn: () => marketplace.saved() });
  const savedIds = useSavedIds();
  return (
    <Screen wide tab="more" title={tr('Saved', 'المحفوظات')} onRefresh={saved.refetch} refreshing={saved.isRefetching}>
      <QueryView query={saved} shape="cards">
        {(all) => {
          const units = all.units.filter(({ id }) => savedIds.has(id));
          const projects = all.projects.filter(({ id }) => savedIds.has(id));
          return (
          <>
            <Txt look="heading">{t.sections.savedUnits}</Txt>
            {units.length === 0 ? <Card><Txt color={colors.slate600}>{t.empty.savedUnits}</Txt></Card> : <Grid>{units.map((unit) => <UnitCard key={unit.id} unit={unit} isSaved />)}</Grid>}
            <Txt look="heading">{t.sections.savedProjects}</Txt>
            {projects.length === 0 ? <Card><Txt color={colors.slate600}>{t.empty.savedProjects}</Txt></Card> : <Grid>{projects.map((project) => <ProjectCard key={project.id} project={project} isSaved />)}</Grid>}
          </>
          );
        }}
      </QueryView>
    </Screen>
  );
}

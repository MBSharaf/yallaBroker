import { useQuery } from '@tanstack/react-query';
import { marketplace, type ProjectSearchParams, type SponsoredSlotDto } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { EmptyState, GlassButton, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { QueryView } from '../session/QueryView';
import { marketCopy } from './copy';
import { ProjectCard, useSavedIds } from './MarketCards';
import { overviewQuery, projectsSearchQuery } from './queries';

/** Counts each advert once per visit, as the advertiser's report expects. */
function useImpressions(slots: SponsoredSlotDto[]) {
  const counted = useRef(new Set<string>());
  useEffect(() => {
    for (const { campaignId } of slots) {
      if (counted.current.has(campaignId)) continue;
      counted.current.add(campaignId);
      void marketplace.recordImpression(campaignId).catch(() => undefined);
    }
  }, [slots]);
}

const NO_SLOTS: SponsoredSlotDto[] = [];

export function MarketplaceProjectsPage() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const [search, setSearch] = useState('');
  const [projectType, setProjectType] = useState('');
  const [sortBy, setSortBy] = useState<ProjectSearchParams['sortBy']>('newest');
  const [offersOnly, setOffersOnly] = useState(false);
  const [earlyOnly, setEarlyOnly] = useState(false);
  const savedIds = useSavedIds();
  const slots = useQuery(overviewQuery).data?.featuredSlots ?? NO_SLOTS;
  useImpressions(slots);
  const projects = useQuery(
    projectsSearchQuery({
      search: useDeferredValue(search.trim()) || undefined,
      projectType: projectType ? Number(projectType) : undefined,
      hasOffersOnly: offersOnly || undefined,
      earlyAccessOnly: earlyOnly || undefined,
      sortBy,
      pageSize: 24,
    }),
  );
  const filtered = Boolean(search || projectType || offersOnly || earlyOnly);
  const adverts = filtered ? NO_SLOTS : slots;

  return (
    <div className="s-row">
      <div role="search" aria-label={t.filters.searchProjects} className="s-card grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr]">
        <TextField label={t.tabs.projects} type="search" placeholder={t.filters.searchProjects} value={search} onChange={(e) => setSearch(e.target.value)} />
        <SelectField
          label={cat.type}
          value={projectType}
          onChange={(e) => setProjectType(e.target.value)}
          options={[{ value: '', label: t.filters.allTypes }, ...Object.entries(cat.projectTypes).map(([value, label]) => ({ value, label }))]}
        />
        <SelectField
          label={marketCopy[locale].sort}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as ProjectSearchParams['sortBy'])}
          options={[
            { value: 'newest', label: t.filters.sortNewest },
            { value: 'price_asc', label: t.filters.sortPriceAsc },
            { value: 'price_desc', label: t.filters.sortPriceDesc },
          ]}
        />
        <div className="s-chips sm:col-span-2 lg:col-span-3">
          <GlassButton size="sm" variant="glass" aria-pressed={offersOnly} onClick={() => setOffersOnly(!offersOnly)}>{t.filters.offersOnly}</GlassButton>
          <GlassButton size="sm" variant="glass" aria-pressed={earlyOnly} onClick={() => setEarlyOnly(!earlyOnly)}>{t.filters.earlyAccessOnly}</GlassButton>
        </div>
      </div>
      <QueryView query={projects} shape="cards">
        {(page) =>
          page.items.length === 0 ? (
            <EmptyState title={t.empty.projects} />
          ) : (
            <div className="s-row s-g3">
              {adverts.map(({ campaignId, project }) => (
                <ProjectCard
                  key={campaignId}
                  isAd
                  project={project}
                  isSaved={savedIds.has(project.id)}
                  onOpen={() => void marketplace.recordClick(campaignId).catch(() => undefined)}
                />
              ))}
              {page.items
                .filter((project) => !adverts.some((slot) => slot.project.id === project.id))
                .map((project) => <ProjectCard key={project.id} project={project} isSaved={savedIds.has(project.id)} />)}
            </div>
          )
        }
      </QueryView>
    </div>
  );
}

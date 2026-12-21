import { useQuery } from '@tanstack/react-query';
import {
  formatCurrency,
  SavedTargetKind,
  type MarketplaceProjectCard,
  type ProjectSearchParams,
} from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import {
  BentoGrid,
  buttonClass,
  cn,
  GlassButton,
  GlassCard,
  SelectField,
  StatusPill,
  TextField,
  useLocale,
} from '@yallabroker/ui';
import { Building2, MapPin, Percent } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { QueryView } from '../session/QueryView';
import { SaveItemButton, VisibilityBadges } from './MarketplaceBadges';
import { projectsSearchQuery } from './queries';

interface MarketplaceProjectsTabProps {
  savedProjectIds: ReadonlySet<string>;
}

export function MarketplaceProjectsTab({ savedProjectIds }: MarketplaceProjectsTabProps) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const [search, setSearch] = useState('');
  const [projectType, setProjectType] = useState('');
  const [sortBy, setSortBy] = useState<ProjectSearchParams['sortBy']>('newest');
  const [offersOnly, setOffersOnly] = useState(false);
  const [earlyAccessOnly, setEarlyAccessOnly] = useState(false);

  const params: ProjectSearchParams = {
    search: search.trim() || undefined,
    projectType: projectType ? Number(projectType) : undefined,
    hasOffersOnly: offersOnly || undefined,
    earlyAccessOnly: earlyAccessOnly || undefined,
    sortBy,
    pageSize: 24,
  };
  const projects = useQuery(projectsSearchQuery(params));

  const typeOptions = [
    { value: '', label: t.filters.allTypes },
    ...Object.entries(cat.projectTypes).map(([value, label]) => ({ value, label })),
  ];

  return (
    <div className="flex flex-col gap-5">
      <GlassCard className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TextField
          label={t.tabs.projects}
          placeholder={t.filters.searchProjects}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:col-span-2"
        />
        <SelectField
          label={cat.type}
          value={projectType}
          onChange={(e) => setProjectType(e.target.value)}
          options={typeOptions}
        />
        <SelectField
          label={t.filters.sortNewest}
          value={sortBy ?? 'newest'}
          onChange={(e) => setSortBy(e.target.value as ProjectSearchParams['sortBy'])}
          options={[
            { value: 'newest', label: t.filters.sortNewest },
            { value: 'price_asc', label: t.filters.sortPriceAsc },
            { value: 'price_desc', label: t.filters.sortPriceDesc },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
          <GlassButton
            size="sm"
            variant={offersOnly ? 'primary' : 'glass'}
            aria-pressed={offersOnly}
            onClick={() => setOffersOnly((v) => !v)}
          >
            <Percent aria-hidden className="size-3.5" />
            {t.filters.offersOnly}
          </GlassButton>
          <GlassButton
            size="sm"
            variant={earlyAccessOnly ? 'primary' : 'glass'}
            aria-pressed={earlyAccessOnly}
            onClick={() => setEarlyAccessOnly((v) => !v)}
          >
            {t.filters.earlyAccessOnly}
          </GlassButton>
          {(search || projectType || offersOnly || earlyAccessOnly) && (
            <GlassButton
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearch('');
                setProjectType('');
                setOffersOnly(false);
                setEarlyAccessOnly(false);
              }}
            >
              {t.filters.reset}
            </GlassButton>
          )}
        </div>
      </GlassCard>

      <QueryView query={projects}>
        {(page) =>
          page.items.length === 0 ? (
            <GlassCard>
              <p className="py-10 text-center text-ink-soft">{t.empty.projects}</p>
            </GlassCard>
          ) : (
            <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
              {page.items.map((project) => (
                <MarketplaceProjectCardView
                  key={project.id}
                  project={project}
                  isSaved={savedProjectIds.has(project.id)}
                />
              ))}
            </BentoGrid>
          )
        }
      </QueryView>
    </div>
  );
}

export function MarketplaceProjectCardView({
  project,
  isSaved,
}: {
  project: MarketplaceProjectCard;
  isSaved: boolean;
}) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];

  return (
    <GlassCard interactive className="flex flex-col gap-4">
      {project.coverImageUrl && (
        <div className="aspect-[16/10] overflow-hidden rounded-panel bg-surface-muted">
          <img
            src={project.coverImageUrl}
            alt={project.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            className="size-full object-cover transition-transform duration-500 hover:scale-105"
          />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <StatusPill>{cat.projectTypes[project.type]}</StatusPill>
        <VisibilityBadges
          isPrivateVipAccess={project.isPrivateVipAccess}
          isEarlyAccessActive={project.isEarlyAccessActive}
          isSummaryOnly={project.isSummaryOnly}
          earlyAccessEndsAtUtc={project.earlyAccessEndsAtUtc}
        />
        {project.activeOfferCount > 0 && (
          <StatusPill tone="success">{t.offersCount(project.activeOfferCount)}</StatusPill>
        )}
      </div>
      <div>
        <Link
          to={`/portal/marketplace/developers/${project.developerId}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-deep hover:underline"
        >
          <Building2 aria-hidden className="size-3.5" />
          {project.developerName}
        </Link>
        <h3 className="mt-1 text-lg font-extrabold wrap-anywhere">{project.name}</h3>
        <p className="mt-0.5 flex items-center gap-1 text-sm text-ink-soft">
          <MapPin aria-hidden className="size-3.5 shrink-0" />
          {project.district} · {project.city}
        </p>
      </div>
      <div className="text-sm">
        {project.fromPrice !== null ? (
          <p>
            <span className="text-ink-soft">{t.fromPrice} </span>
            <strong className="text-base font-extrabold text-emerald-deep tabular-nums">
              <bdi>{formatCurrency(project.fromPrice, project.currencyCode, locale)}</bdi>
            </strong>
          </p>
        ) : (
          <p className="text-ink-soft">{cat.noPrice}</p>
        )}
        {project.availableUnitsCount !== null && (
          <p className="mt-0.5 text-xs text-ink-soft">{t.availableUnits(project.availableUnitsCount)}</p>
        )}
      </div>
      <div className="mt-auto flex items-center gap-2 pt-2">
        <Link
          to={`/portal/marketplace/projects/${project.id}`}
          className={cn(buttonClass({ variant: 'primary', size: 'sm' }), 'flex-1')}
        >
          {t.actions.viewProject}
        </Link>
        <SaveItemButton targetKind={SavedTargetKind.Project} targetId={project.id} isSaved={isSaved} />
      </div>
    </GlassCard>
  );
}

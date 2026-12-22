import { useQuery } from '@tanstack/react-query';
import { marketplaceCopy } from '@yallabroker/core/copy';
import { BentoGrid, buttonClass, cn, GlassCard, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { Building2, Globe } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { FollowDeveloperButton } from '../notifications/FollowDeveloperButton';
import { followStatusQuery } from '../notifications/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { developersQuery } from './queries';

export function MarketplaceDevelopersTab() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const { can } = usePermissions();
  const [search, setSearch] = useState('');
  const developers = useQuery(developersQuery(search.trim()));
  const followStatus = useQuery({ ...followStatusQuery, enabled: can('marketplace.follow.manage') });
  const followedIds = new Set(followStatus.data?.followedDeveloperIds ?? []);

  return (
    <div className="flex flex-col gap-5">
      <GlassCard>
        <TextField
          label={t.tabs.developers}
          placeholder={t.filters.searchDevelopers}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </GlassCard>

      <QueryView query={developers}>
        {(page) =>
          page.items.length === 0 ? (
            <GlassCard>
              <p className="py-10 text-center text-ink-soft">{t.empty.developers}</p>
            </GlassCard>
          ) : (
            <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
              {page.items.map((dev) => (
                <GlassCard key={dev.id} interactive className="flex flex-col gap-4">
                  <div className="flex items-center gap-3">
                    {dev.logoUrl ? (
                      <img
                        src={dev.logoUrl}
                        alt={dev.name}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="size-12 rounded-panel object-cover shadow-xs"
                      />
                    ) : (
                      <div className="grid size-12 shrink-0 place-items-center rounded-panel bg-mint-tint text-emerald-deep">
                        <Building2 aria-hidden className="size-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-extrabold">{dev.name}</h2>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <StatusPill>{t.projectsCount(dev.visibleProjectsCount)}</StatusPill>
                        {dev.activeOffersCount > 0 && (
                          <StatusPill tone="success">{t.offersCount(dev.activeOffersCount)}</StatusPill>
                        )}
                      </div>
                    </div>
                  </div>
                  {dev.about && <p className="line-clamp-3 text-sm text-ink-soft">{dev.about}</p>}
                  {dev.website && (
                    <p className="flex items-center gap-1.5 truncate text-xs text-ink-soft" dir="ltr">
                      <Globe aria-hidden className="size-3.5 shrink-0" />
                      {dev.website}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
                    <Link
                      to={`/portal/marketplace/developers/${dev.id}`}
                      className={cn(buttonClass({ variant: 'glass', size: 'sm' }), 'flex-1')}
                    >
                      {t.actions.viewDeveloper}
                    </Link>
                    <FollowDeveloperButton developerId={dev.id} isFollowing={followedIds.has(dev.id)} />
                  </div>
                </GlassCard>
              ))}
            </BentoGrid>
          )
        }
      </QueryView>
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { marketplaceCopy } from '@yallabroker/core/copy';
import { Avatar, buttonClass, EmptyState, Pairs, TextField, useLocale } from '@yallabroker/ui';
import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router';
import { FollowDeveloperButton } from '../notifications/FollowDeveloperButton';
import { followStatusQuery } from '../notifications/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { marketCopy } from './copy';
import { developersQuery } from './queries';

export function MarketplaceDevelopersPage() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const own = marketCopy[locale];
  const { can } = usePermissions();
  const [search, setSearch] = useState('');
  const developers = useQuery(developersQuery(useDeferredValue(search.trim())));
  const followed = useQuery({ ...followStatusQuery, enabled: can('marketplace.follow.manage') }).data?.followedDeveloperIds ?? [];

  return (
    <div className="s-row">
      <TextField label={t.tabs.developers} type="search" placeholder={t.filters.searchDevelopers} value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-lg" />
      <QueryView query={developers}>
        {(page) =>
          page.items.length === 0 ? (
            <EmptyState title={t.empty.developers} />
          ) : (
            <div className="s-row s-g3">
              {page.items.map((developer) => (
                <article key={developer.id} className="s-card s-lift flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    {developer.logoUrl ? (
                      <span className="s-thumb lg"><PropertyPhoto src={developer.logoUrl} alt="" className="size-full" /></span>
                    ) : (
                      <Avatar name={developer.name} large />
                    )}
                    <h2 className="s-h2 min-w-0 wrap-anywhere"><bdi>{developer.name}</bdi></h2>
                  </div>
                  {developer.about && <p className="s-sub line-clamp-2">{developer.about}</p>}
                  <Pairs
                    items={[
                      { label: own.projects, value: developer.visibleProjectsCount },
                      { label: own.liveOffers, value: developer.activeOffersCount },
                    ]}
                  />
                  <div className="s-chips mt-auto">
                    <FollowDeveloperButton developerId={developer.id} isFollowing={followed.includes(developer.id)} />
                    <Link to={`/portal/marketplace/developers/${developer.id}`} aria-label={`${own.open}: ${developer.name}`} className={buttonClass({ variant: 'glass' })}>
                      {own.open}
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )
        }
      </QueryView>
      <p className="s-note">{own.followNote}</p>
    </div>
  );
}

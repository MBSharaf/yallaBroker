import { useQuery } from '@tanstack/react-query';
import { formatAgo } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { Avatar, EmptyState, Pairs, StatusPill, useLocale } from '@yallabroker/ui';
import { Link, useParams } from 'react-router';
import { FollowDeveloperButton } from '../notifications/FollowDeveloperButton';
import { followStatusQuery } from '../notifications/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { marketCopy } from './copy';
import { AskButton, ProjectCard, useSavedIds } from './MarketCards';
import { developerProfileQuery } from './queries';

export function MarketplaceDeveloperPage() {
  const { developerId = '' } = useParams();
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const own = marketCopy[locale];
  const { can } = usePermissions();
  const profile = useQuery(developerProfileQuery(developerId));
  const savedIds = useSavedIds();
  const followed = useQuery({ ...followStatusQuery, enabled: can('marketplace.follow.manage') }).data?.followedDeveloperIds ?? [];

  return (
    <div className="s-row">
      <Link to="/portal/marketplace/developers" className="s-pill s-sm justify-self-start">{own.back}</Link>
      <QueryView query={profile}>
        {(developer) => {
          const available = developer.projects.reduce((sum, project) => sum + (project.availableUnitsCount ?? 0), 0);
          return (
            <>
              <div>
                <div className="s-cover"><PropertyPhoto src={developer.coverUrl ?? developer.projects[0]?.coverImageUrl ?? null} alt="" loading="eager" className="size-full" /></div>
                <section className="s-card s-over">
                  <div className="s-hd">
                    <div className="flex min-w-0 items-center gap-3.5">
                      {developer.logoUrl ? (
                        <span className="s-thumb lg"><PropertyPhoto src={developer.logoUrl} alt="" className="size-full" /></span>
                      ) : (
                        <Avatar name={developer.name} large />
                      )}
                      <div className="min-w-0">
                        <h2 className="s-h2 text-xl wrap-anywhere"><bdi>{developer.name}</bdi></h2>
                        {developer.about && <p className="s-sub">{developer.about}</p>}
                      </div>
                    </div>
                    <div className="s-chips">
                      <FollowDeveloperButton developerId={developer.id} isFollowing={followed.includes(developer.id)} />
                      <AskButton about={{ developerTenantId: developer.id }} />
                    </div>
                  </div>
                  <Pairs
                    columns={3}
                    items={[
                      { label: own.projects, value: developer.projects.length },
                      { label: own.available, value: own.found(available) },
                      { label: own.liveOffers, value: developer.activeOffers.length },
                    ]}
                  />
                  <p className="s-chips s-sub mt-3">
                    {[developer.website, developer.phone, developer.email].filter(Boolean).map((line) => <bdi key={line} dir="ltr">{line}</bdi>)}
                  </p>
                </section>
              </div>
              {developer.projects.length === 0 ? (
                <EmptyState title={t.empty.projects} />
              ) : (
                <div className="s-row s-g3">
                  {developer.projects.map((project) => <ProjectCard key={project.id} project={project} isSaved={savedIds.has(project.id)} />)}
                </div>
              )}
              {developer.recentPosts.length > 0 && (
                <section className="s-card">
                  <h2 className="s-h2 mb-3">{t.sections.feed}</h2>
                  <ul className="divide-y divide-hairline">
                    {developer.recentPosts.map((post) => (
                      <li key={post.id} className="py-3">
                        <div className="s-hd mb-1">
                          <h3 className="font-semibold wrap-anywhere">{post.title}</h3>
                          <StatusPill>{catalogCopy[locale].posts.types[post.postType]}</StatusPill>
                        </div>
                        <p className="text-sm whitespace-pre-line wrap-anywhere">{post.body}</p>
                        <small className="s-sub">{formatAgo(post.publishedAtUtc, locale)}</small>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          );
        }}
      </QueryView>
    </div>
  );
}

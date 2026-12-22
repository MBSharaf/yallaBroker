import { useQuery } from '@tanstack/react-query';
import { formatDate } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { BentoGrid, buttonClass, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { ArrowLeft, Building2, Globe, Mail, Phone } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { FollowDeveloperButton } from '../notifications/FollowDeveloperButton';
import { followStatusQuery } from '../notifications/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { MarketplaceProjectCardView } from './MarketplaceProjectsTab';
import { developerProfileQuery, savedQuery } from './queries';

export function MarketplaceDeveloperPage() {
  const { developerId = '' } = useParams();
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const { can } = usePermissions();
  const profile = useQuery(developerProfileQuery(developerId));
  const saved = useQuery({ ...savedQuery, enabled: can('marketplace.saved.manage') });
  const followStatus = useQuery({ ...followStatusQuery, enabled: can('marketplace.follow.manage') });
  const savedProjectIds = new Set((saved.data?.projects ?? []).map((p) => p.id));
  const isFollowing = (followStatus.data?.followedDeveloperIds ?? []).includes(developerId);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link to="/portal/marketplace" className={buttonClass({ variant: 'ghost', size: 'sm' })}>
          <ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />
          {t.actions.backToMarketplace}
        </Link>
      </div>

      <QueryView query={profile}>
        {(dev) => (
          <>
            <GlassCard className="flex flex-col gap-4 overflow-hidden">
              {dev.coverUrl && (
                <div className="relative h-48 overflow-hidden rounded-panel bg-surface-muted sm:h-56">
                  <img
                    src={dev.coverUrl}
                    alt={dev.name}
                    referrerPolicy="no-referrer"
                    className="size-full object-cover"
                  />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent"
                  />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-4">
                {dev.logoUrl ? (
                  <img
                    src={dev.logoUrl}
                    alt={dev.name}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="size-16 rounded-panel object-cover shadow-xs"
                  />
                ) : (
                  <div className="grid size-16 shrink-0 place-items-center rounded-panel bg-mint-tint text-emerald-deep">
                    <Building2 aria-hidden className="size-8" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="text-2xl font-extrabold">{dev.name}</h2>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <StatusPill>{t.projectsCount(dev.projects.length)}</StatusPill>
                    {dev.activeOffers.length > 0 && (
                      <StatusPill tone="success">{t.offersCount(dev.activeOffers.length)}</StatusPill>
                    )}
                  </div>
                </div>
                <FollowDeveloperButton developerId={dev.id} isFollowing={isFollowing} />
              </div>
              {dev.about && <p className="text-sm leading-relaxed text-ink-soft">{dev.about}</p>}
              <div className="flex flex-wrap gap-4 text-xs text-ink-soft" dir="ltr">
                {dev.website && (
                  <span className="inline-flex items-center gap-1.5">
                    <Globe aria-hidden className="size-3.5" />
                    {dev.website}
                  </span>
                )}
                {dev.phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone aria-hidden className="size-3.5" />
                    <bdi dir="ltr">{dev.phone}</bdi>
                  </span>
                )}
                {dev.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail aria-hidden className="size-3.5" />
                    {dev.email}
                  </span>
                )}
              </div>
            </GlassCard>

            <section className="flex flex-col gap-4">
              <h2 className="text-lg font-extrabold">{t.tabs.projects}</h2>
              {dev.projects.length === 0 ? (
                <GlassCard>
                  <p className="py-8 text-center text-ink-soft">{t.empty.projects}</p>
                </GlassCard>
              ) : (
                <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                  {dev.projects.map((project) => (
                    <MarketplaceProjectCardView
                      key={project.id}
                      project={project}
                      isSaved={savedProjectIds.has(project.id)}
                    />
                  ))}
                </BentoGrid>
              )}
            </section>

            {dev.recentPosts.length > 0 && (
              <section className="flex flex-col gap-4">
                <h2 className="text-lg font-extrabold">{t.sections.feed}</h2>
                <div className="grid gap-4 lg:grid-cols-2">
                  {dev.recentPosts.map((post) => (
                    <GlassCard key={post.id} className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <StatusPill>{cat.posts.types[post.postType]}</StatusPill>
                        <span className="text-xs text-ink-soft">{formatDate(post.publishedAtUtc, locale)}</span>
                      </div>
                      <h3 className="font-bold wrap-anywhere">{post.title}</h3>
                      <p className="text-sm text-ink-soft whitespace-pre-line wrap-anywhere">{post.body}</p>
                    </GlassCard>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </QueryView>
    </div>
  );
}

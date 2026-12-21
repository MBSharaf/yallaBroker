import { useQuery } from '@tanstack/react-query';
import { formatDate } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { cn, GlassButton, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { Pin } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { QueryView } from '../session/QueryView';
import { communitiesQuery, feedQuery } from './queries';

export function CommunitiesPage() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const [selectedCommunityId, setSelectedCommunityId] = useState<string>('');
  const communities = useQuery(communitiesQuery);
  const feed = useQuery(feedQuery(selectedCommunityId || undefined));

  return (
    <div className="flex flex-col gap-6">
      <QueryView query={communities}>
        {(items) => (
          <div className="flex flex-wrap gap-2">
            <GlassButton
              size="sm"
              variant={selectedCommunityId === '' ? 'primary' : 'glass'}
              aria-pressed={selectedCommunityId === ''}
              onClick={() => setSelectedCommunityId('')}
            >
              {t.filters.allCommunities}
            </GlassButton>
            {items.map((community) => {
              const active = selectedCommunityId === community.id;
              return (
                <GlassButton
                  key={community.id}
                  size="sm"
                  variant={active ? 'primary' : 'glass'}
                  aria-pressed={active}
                  onClick={() => setSelectedCommunityId(community.id)}
                >
                  {locale === 'ar' ? community.nameAr : community.nameEn}
                </GlassButton>
              );
            })}
          </div>
        )}
      </QueryView>

      <QueryView query={feed}>
        {(page) =>
          page.items.length === 0 ? (
            <GlassCard>
              <p className="py-10 text-center text-ink-soft">{t.empty.feed}</p>
            </GlassCard>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {page.items.map(({ post, isPinned }) => (
                <GlassCard
                  key={post.id}
                  className={cn('flex flex-col gap-3', isPinned && 'border-vip-gold/40 bg-vip-gold-bg/20')}
                >
                  {post.assets?.[0]?.contentType.startsWith('image/') && (
                    <div className="aspect-[16/9] overflow-hidden rounded-panel bg-surface-muted">
                      <img
                        src={post.assets[0].url}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                      {isPinned && (
                        <StatusPill tone="gold">
                          <Pin aria-hidden className="size-3.5 shrink-0" />
                          {t.pinnedBadge}
                        </StatusPill>
                      )}
                      <StatusPill>{cat.posts.types[post.postType]}</StatusPill>
                    </div>
                    <span className="text-xs text-ink-soft">{formatDate(post.publishedAtUtc, locale)}</span>
                  </div>
                  <div>
                    <Link
                      to={`/portal/marketplace/developers/${post.developerId}`}
                      className="text-xs font-semibold text-emerald-deep hover:underline"
                    >
                      {post.developerName}
                    </Link>
                    <h3 className="mt-1 text-lg font-extrabold wrap-anywhere">{post.title}</h3>
                    {post.projectId && post.projectName && (
                      <Link
                        to={`/portal/marketplace/projects/${post.projectId}`}
                        className="mt-0.5 inline-block text-xs font-semibold text-ink-soft hover:text-emerald-deep"
                      >
                        {post.projectName}
                      </Link>
                    )}
                    <p className="mt-2 text-sm leading-relaxed text-ink-soft whitespace-pre-line wrap-anywhere">
                      {post.body}
                    </p>
                  </div>
                </GlassCard>
              ))}
            </div>
          )
        }
      </QueryView>
    </div>
  );
}

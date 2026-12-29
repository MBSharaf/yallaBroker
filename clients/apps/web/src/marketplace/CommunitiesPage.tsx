import { useQuery } from '@tanstack/react-query';
import { formatAgo } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { buttonClass, EmptyState, StatusPill, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { QueryView } from '../session/QueryView';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { marketCopy } from './copy';
import { AskButton } from './MarketCards';
import { communitiesQuery, feedQuery } from './queries';

export function CommunitiesPage() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const own = marketCopy[locale];
  const [communityId, setCommunityId] = useState('');
  const communities = useQuery(communitiesQuery).data ?? [];
  const feed = useQuery(feedQuery(communityId || undefined));

  return (
    <div className="s-row">
      <div className="s-chips">
        {[{ id: '', nameAr: t.filters.allCommunities, nameEn: t.filters.allCommunities }, ...communities].map((community) => (
          <button key={community.id} type="button" className="s-pill s-sm" aria-pressed={communityId === community.id} onClick={() => setCommunityId(community.id)}>
            {locale === 'ar' ? community.nameAr : community.nameEn}
          </button>
        ))}
      </div>
      <QueryView query={feed} shape="cards">
        {(page) =>
          page.items.length === 0 ? (
            <EmptyState title={t.empty.feed} />
          ) : (
            <div className="s-row s-g3">
              {page.items.map(({ post, isPinned }) => {
                const photo = post.assets.find((asset) => asset.contentType.startsWith('image/'));
                return (
                  <article key={post.id} className="s-card flex flex-col">
                    {photo && (
                      <div className="s-photo sh"><PropertyPhoto src={photo.url} alt={post.title} className="size-full" /></div>
                    )}
                    <div className="s-chips mb-2">
                      {isPinned && <StatusPill tone="vip">{t.pinnedBadge}</StatusPill>}
                      <StatusPill>{catalogCopy[locale].posts.types[post.postType]}</StatusPill>
                    </div>
                    <h2 className="s-h2 wrap-anywhere">{post.title}</h2>
                    <p className="mt-1 text-sm whitespace-pre-line wrap-anywhere">{post.body}</p>
                    <p className="s-sub mt-2">
                      <Link to={`/portal/marketplace/developers/${post.developerId}`} className="s-link"><bdi>{post.developerName}</bdi></Link>
                      {locale === 'ar' ? '، ' : ', '}{formatAgo(post.publishedAtUtc, locale)}
                    </p>
                    <div className="s-chips mt-auto pt-3.5">
                      <AskButton about={{ developerTenantId: post.developerId, projectId: post.projectId, unitId: post.unitId }} />
                      {post.projectId && (
                        <Link to={`/portal/marketplace/projects/${post.projectId}`} aria-label={`${own.seeUnits}: ${post.projectName ?? post.title}`} className={buttonClass({ variant: 'glass' })}>
                          {own.seeUnits}
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        }
      </QueryView>
    </div>
  );
}

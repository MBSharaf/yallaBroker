import { useQuery } from '@tanstack/react-query';
import { developerCommunities, formatAgo } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { buttonClass, DataTable, EmptyState, StatusPill, useLocale } from '@yallabroker/ui';
import { Globe } from '@yallabroker/ui/icons';
import { Link } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { developerCopy } from './copy';
import { postsQuery } from './queries';

const SHOWN_POSTS = 5;

export function DeveloperCommunitiesPage() {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const own = developerCopy[locale];
  const { can } = usePermissions();
  const communities = useQuery({ queryKey: ['developer', 'communities'], queryFn: developerCommunities.list });
  const posts = useQuery(postsQuery).data ?? [];

  return (
    <QueryView query={communities} shape="cards">
      {(items) =>
        items.length === 0 ? (
          <EmptyState title={own.noCommunities} icon={<Globe className="size-7" />} />
        ) : (
          <div className="s-row">
            <div className="s-row s-g3">
              {items.map((community) => {
                const name = locale === 'ar' ? community.nameAr : community.nameEn;
                return (
                  <article key={community.id} className="s-card s-lift flex flex-col">
                    <div className="s-photo sh"><PropertyPhoto src={community.coverImageUrl} alt={name} className="size-full" /></div>
                    <div className="s-hd mb-1">
                      <h2 className="s-h2">{name}</h2>
                      <span className="s-sub">{own.communityPosts(community.postsCount)}</span>
                    </div>
                    <p className="s-sub mb-3">{locale === 'ar' ? community.descriptionAr : community.descriptionEn}</p>
                    {can('posts.create') && (
                      <Link to={`/portal/posts?community=${community.id}`} aria-label={`${own.publishIn}: ${name}`} className={`${buttonClass()} mt-auto self-start`}>{own.publishIn}</Link>
                    )}
                  </article>
                );
              })}
            </div>
            <p className="s-note">{own.communitiesNote}</p>
            <section className="s-card">
              <h2 className="s-h2 mb-2">{own.myPosts}</h2>
              {posts.length === 0 ? (
                <p className="s-sub py-4">{own.noPosts}</p>
              ) : (
                <DataTable
                  label={own.myPosts}
                  rows={posts.slice(0, SHOWN_POSTS)}
                  rowKey={(post) => post.id}
                  columns={[
                    { key: 'title', header: t.posts.fieldTitle, cell: (post) => <span className="font-medium">{post.title}</span> },
                    { key: 'project', header: own.project, cell: (post) => <bdi>{post.projectName ?? t.posts.noneLinked}</bdi> },
                    { key: 'when', header: own.when, cell: (post) => formatAgo(post.publishedAtUtc ?? post.createdAtUtc, locale) },
                    { key: 'status', header: own.where, cell: (post) => <StatusPill>{t.posts.statuses[post.status]}</StatusPill> },
                  ]}
                />
              )}
            </section>
          </div>
        )
      }
    </QueryView>
  );
}

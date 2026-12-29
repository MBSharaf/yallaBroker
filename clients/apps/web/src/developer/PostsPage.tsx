import { useQuery } from '@tanstack/react-query';
import { catalog, developerCommunities, formatDate, PostStatus, PostType, type Post } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { EmptyState, GlassButton, GlassCard, Modal, Notice, SelectField, StatusPill, TextField, useLocale, type StatusPillProps } from '@yallabroker/ui';
import { Megaphone, Plus, Trash2 } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { optionsOf } from './formValues';
import { DEVELOPER_KEY, postsQuery, projectsQuery } from './queries';

const STATUS_TONE: Record<number, StatusPillProps['tone']> = {
  [PostStatus.Published]: 'success',
  [PostStatus.Scheduled]: 'gold',
  [PostStatus.Archived]: 'danger',
};

export function PostsPage() {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const [params] = useSearchParams();
  const [creating, setCreating] = useState(params.has('community'));
  const posts = useQuery(postsQuery);
  const projects = useQuery(projectsQuery).data ?? [];
  const setStatus = useAction(
    ({ id, status }: { id: string; status: number }) => catalog.setPostStatus(id, status),
    { done: t.saved, refresh: [DEVELOPER_KEY] },
  );
  const remove = useAction((id: string) => catalog.deletePost(id), { done: t.deleted, refresh: [DEVELOPER_KEY] });

  return (
    <div className="s-row">
      <div>
        {can('posts.create') && (
          <GlassButton onClick={() => setCreating(true)}>
            <Plus aria-hidden className="size-4" />
            {t.posts.newPost}
          </GlassButton>
        )}
      </div>
      {(setStatus.error || remove.error) && <Notice tone="danger">{setStatus.error ?? remove.error}</Notice>}
      <QueryView query={posts} shape="cards">
        {(items) =>
          items.length === 0 ? (
            <EmptyState title={t.posts.none} icon={<Megaphone className="size-7" />} />
          ) : (
            <div className="s-row s-g2">
              {items.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  busy={setStatus.busy || remove.busy}
                  onPublish={() => setStatus.run({ id: post.id, status: PostStatus.Published })}
                  onArchive={() => setStatus.run({ id: post.id, status: PostStatus.Archived })}
                  onDelete={() => remove.run(post.id)}
                />
              ))}
            </div>
          )
        }
      </QueryView>
      {creating && can('posts.create') && (
        <NewPostDialog
          communityId={params.get('community') ?? ''}
          projects={projects.map((p) => ({ value: p.id, label: p.name }))}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}

function PostCard({
  post, busy, onPublish, onArchive, onDelete,
}: { post: Post; busy: boolean; onPublish: () => void; onArchive: () => void; onDelete: () => void }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  return (
    <GlassCard className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={STATUS_TONE[post.status]}>{t.posts.statuses[post.status]}</StatusPill>
          <StatusPill>{t.posts.types[post.type]}</StatusPill>
        </div>
        <span className="text-xs text-ink-soft">{formatDate(post.publishedAtUtc ?? post.createdAtUtc, locale)}</span>
      </div>
      <div>
        <h3 className="text-lg font-semibold wrap-anywhere">{post.title}</h3>
        {post.projectName && <p className="mt-0.5 text-xs font-semibold text-emerald-deep">{post.projectName}</p>}
        <p className="mt-2 text-sm leading-relaxed text-ink-soft whitespace-pre-line wrap-anywhere">{post.body}</p>
      </div>
      <div className="mt-auto flex flex-wrap gap-2 border-t border-hairline pt-4">
        {can('posts.publish') && post.status !== PostStatus.Published && (
          <GlassButton size="sm" busy={busy} onClick={onPublish}>{t.posts.publishNow}</GlassButton>
        )}
        {can('posts.publish') && post.status === PostStatus.Published && (
          <GlassButton size="sm" variant="glass" busy={busy} onClick={onArchive}>{t.posts.archive}</GlassButton>
        )}
        {can('posts.delete') && (
          <GlassButton size="sm" variant="ghost" className="ms-auto text-danger" busy={busy} onClick={onDelete}>
            <Trash2 aria-hidden className="size-4" />
            {t.delete}
          </GlassButton>
        )}
      </div>
    </GlassCard>
  );
}

function NewPostDialog({ projects, communityId, onClose }: { projects: { value: string; label: string }[]; communityId: string; onClose: () => void }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const communities = useQuery({ queryKey: ['developer', 'communities'], queryFn: developerCommunities.list, enabled: can('posts.publish') }).data ?? [];
  const create = useAction(
    async (fields: { title: string; body: string; type: string; projectId: string; publishNow: string; communityId?: string }) => {
      const created = await catalog.createPost({
        title: fields.title,
        body: fields.body,
        type: Number(fields.type) || PostType.GeneralAnnouncement,
        projectId: fields.projectId || null,
      });
      if (fields.communityId) await developerCommunities.assignPost(created.id, [fields.communityId]);
      if (fields.publishNow === 'yes') {
        return catalog.setPostStatus(created.id, PostStatus.Published);
      }
      return created;
    },
    { done: t.saved, refresh: [DEVELOPER_KEY], onDone: onClose },
  );

  return (
    <Modal open size="wide" onClose={onClose} closeLabel={t.close} title={t.posts.newPost}>
      <form
        className="grid gap-5 sm:grid-cols-2"
        onSubmit={onFields<'title' | 'body' | 'type' | 'projectId' | 'publishNow' | 'communityId'>((fields) => create.run(fields))}
      >
        {create.error && <div className="sm:col-span-2"><Notice tone="danger">{create.error}</Notice></div>}
        <TextField name="title" label={t.posts.fieldTitle} maxLength={200} required className="sm:col-span-2" />
        <SelectField name="type" label={t.posts.fieldType} defaultValue={String(PostType.ProjectUpdate)} options={optionsOf(t.posts.types)} />
        <SelectField name="projectId" label={t.posts.fieldProject} defaultValue="" options={[{ value: '', label: t.posts.noneLinked }, ...projects]} />
        <label className="grid gap-1.5 text-sm text-ink-soft sm:col-span-2">
          {t.posts.fieldBody}
          <textarea name="body" rows={4} maxLength={4000} required className="rounded-panel border border-hairline bg-surface px-3.5 py-2.5 text-sm text-ink" />
        </label>
        {communities.length > 0 && (
          <SelectField
            // The list arrives after the form opens, and only then can the chosen community be selected.
            key={communities.length}
            name="communityId"
            label={t.posts.community}
            defaultValue={communityId}
            options={[{ value: '', label: t.posts.noCommunity }, ...communities.map((item) => ({ value: item.id, label: locale === 'ar' ? item.nameAr : item.nameEn }))]}
          />
        )}
        <SelectField
          name="publishNow"
          label={t.status}
          defaultValue="yes"
          options={[{ value: 'yes', label: t.posts.publishNow }, { value: 'no', label: t.posts.statuses[PostStatus.Draft] ?? 'Draft' }]}
        />
        <GlassButton type="submit" disabled={create.busy} className="self-end">{t.save}</GlassButton>
      </form>
    </Modal>
  );
}

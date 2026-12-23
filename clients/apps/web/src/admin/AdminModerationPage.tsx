import { useQuery } from '@tanstack/react-query';
import {
  AnnouncementAudience,
  AnnouncementSeverity,
  formatDate,
  platformAdminApi,
  type ModeratablePostItem,
} from '@yallabroker/core';
import { platformAdminCopy } from '@yallabroker/core/copy';
import { Avatar, CheckboxField, GlassButton, GlassCard, Modal, Notice, SelectField, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { useState, type FormEvent } from 'react';
import { usePermissions } from '../portal/permissions';
import { toLocalInput } from '../session/localInput';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { useNow } from '../session/useNow';
import { controlCopy } from './controlCopy';
import { adminHomeCopy } from './copy';
import { ModerationProjects } from './ModerationProjects';
import {
  ADMIN_ANALYTICS_KEY,
  ADMIN_ANNOUNCEMENTS_KEY,
  ADMIN_MODERATION_HISTORY_KEY,
  ADMIN_MODERATION_POSTS_KEY,
  adminAnnouncementsQuery,
} from './platformAdminQueries';

type Tab = 'posts' | 'projects' | 'history' | 'announcements';

const TWO_WEEKS = 14 * 24 * 3_600_000;

export function AdminModerationPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const t = platformAdminCopy[locale].moderation;
  const own = adminHomeCopy[locale];
  const { can } = usePermissions();

  const [tab, setTab] = useState<Tab>('posts');
  const [search, setSearch] = useState('');
  const [removingPost, setRemovingPost] = useState<ModeratablePostItem | null>(null);
  const [reason, setReason] = useState('');

  // Announcement form state
  const [titleEn, setTitleEn] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [bodyAr, setBodyAr] = useState('');
  const [audience, setAudience] = useState<number>(AnnouncementAudience.All);
  const control = controlCopy[locale];
  const now = useNow();
  const [startsAt, setStartsAt] = useState(() => toLocalInput(now));
  const [endsAt, setEndsAt] = useState(() => toLocalInput(now + TWO_WEEKS));
  const [severity, setSeverity] = useState<number>(AnnouncementSeverity.Info);
  const [notifyAudience, setNotifyAudience] = useState(true);

  const postsQuery = useQuery({
    queryKey: [...ADMIN_MODERATION_POSTS_KEY, search],
    queryFn: () => platformAdminApi.moderationPosts({ search: search || undefined, pageSize: 30 }),
    enabled: tab === 'posts',
  });

  const historyQuery = useQuery({
    queryKey: ADMIN_MODERATION_HISTORY_KEY,
    queryFn: () => platformAdminApi.moderationHistory(1, 30),
    enabled: tab === 'history',
  });

  const announcementsQuery = useQuery({
    ...adminAnnouncementsQuery,
    enabled: tab === 'announcements',
  });

  const removeAction = useAction(
    ({ postId, why }: { postId: string; why: string }) =>
      platformAdminApi.removeViolatingPost(postId, why),
    {
      done: t.confirmRemove,
      refresh: [ADMIN_MODERATION_POSTS_KEY, ADMIN_MODERATION_HISTORY_KEY, ADMIN_ANALYTICS_KEY],
      onDone: () => {
        setRemovingPost(null);
        setReason('');
      },
    },
  );

  const createAnnouncement = useAction(
    () =>
      platformAdminApi.createAnnouncement({
        titleEn,
        titleAr,
        bodyEn,
        bodyAr,
        audience,
        severity,
        startsAtUtc: new Date(startsAt).toISOString(),
        endsAtUtc: new Date(endsAt).toISOString(),
        isActive: true,
        notifyAudience,
      }),
    {
      done: t.publishBtn,
      refresh: [ADMIN_ANNOUNCEMENTS_KEY],
      onDone: () => {
        setTitleEn('');
        setTitleAr('');
        setBodyEn('');
        setBodyAr('');
      },
    },
  );

  const deleteAnnouncement = useAction((id: string) => platformAdminApi.deleteAnnouncement(id), {
    refresh: [ADMIN_ANNOUNCEMENTS_KEY],
  });

  const closeRemoval = () => {
    setRemovingPost(null);
    setReason('');
    removeAction.reset();
  };

  const handlePublishAnnouncement = (e: FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim() || !titleAr.trim() || !bodyEn.trim() || !bodyAr.trim()) return;
    createAnnouncement.run();
  };

  return (
    <div className="s-row">
      <div className="s-chips">
        {(
          [
            ['posts', t.postsTab],
            ['projects', control.projectsTab],
            ['history', t.historyTab],
            ['announcements', t.announcementsTab],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" className="s-pill" aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {(createAnnouncement.error || deleteAnnouncement.error) && (
        <Notice tone="danger">
          {createAnnouncement.error || deleteAnnouncement.error}
        </Notice>
      )}

      {tab === 'projects' && <ModerationProjects />}

      {tab === 'posts' && (
        <GlassCard>
          <TextField label={t.searchPlaceholder} type="search" value={search} onChange={(event) => setSearch(event.target.value)} className="mb-3 max-w-md" />
          <QueryView query={postsQuery}>
            {(page) =>
              page.items.length === 0 ? (
                <p className="s-sub py-8 text-center">{t.noPosts}</p>
              ) : (
                <ul className="divide-y divide-hairline">
                  {page.items.map((post) => (
                    <li key={post.postId} className="flex flex-wrap items-start gap-3 py-4">
                      <Avatar name={post.developerName} />
                      <div className="min-w-0 flex-1 basis-56">
                        <h3 className="font-medium wrap-anywhere">{post.title}</h3>
                        <p className="s-sub">
                          <bdi>{post.developerName}</bdi>
                          {post.projectName && <> · <bdi>{post.projectName}</bdi></>} · {formatDate(post.publishedAtUtc, locale)}
                        </p>
                        <p className="mt-1.5 line-clamp-3 text-sm wrap-anywhere">{post.body}</p>
                      </div>
                      {can('platform.posts.moderate_delete') && (
                        <GlassButton size="sm" variant="glass" className="text-danger" aria-label={`${t.removeBtn}: ${post.title}`} onClick={() => setRemovingPost(post)}>{t.removeBtn}</GlassButton>
                      )}
                    </li>
                  ))}
                </ul>
              )
            }
          </QueryView>
        </GlassCard>
      )}

      {removingPost && (
        <Modal open onClose={closeRemoval} closeLabel={own.cancel} title={`${t.removeBtn}: ${removingPost.title}`}>
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (reason.trim().length >= 5) removeAction.run({ postId: removingPost.postId, why: reason.trim() });
            }}
          >
            {removeAction.error && <Notice tone="danger">{removeAction.error}</Notice>}
            <TextField label={t.reasonLabel} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t.reasonPlaceholder} minLength={5} required />
            <GlassButton type="submit" variant="danger" className="justify-self-start" disabled={removeAction.busy || reason.trim().length < 5}>{t.confirmRemove}</GlassButton>
          </form>
        </Modal>
      )}

      {tab === 'history' && (
        <GlassCard>
          <QueryView query={historyQuery}>
            {(page) =>
              page.items.length === 0 ? (
                <p className="s-sub py-8 text-center">{t.noHistory}</p>
              ) : (
                <div className="divide-y divide-hairline">
                  {page.items.map((rec) => (
                    <div key={rec.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                      <div>
                        <p className="font-medium">{rec.postTitle}</p>
                        <p className="s-sub">{rec.developerName}</p>
                        <p className="mt-1 text-sm">{rec.reason}</p>
                      </div>
                      <span className="s-sub">{formatDate(rec.moderatedAtUtc, locale)}</span>
                    </div>
                  ))}
                </div>
              )
            }
          </QueryView>
        </GlassCard>
      )}

      {tab === 'announcements' && (
        <div className="s-row s-g53">
          {can('platform.announcements.manage') && (
            <GlassCard className="self-start">
              <h2 className="s-h2 mb-4">{t.newAnnouncement}</h2>
              <form onSubmit={handlePublishAnnouncement} className="flex flex-col gap-3">
                <TextField label={t.titleEn} value={titleEn} onChange={(e) => setTitleEn(e.target.value)} dir="ltr" required />
                <TextField label={t.titleAr} value={titleAr} onChange={(e) => setTitleAr(e.target.value)} dir="rtl" required />
                <TextField label={t.bodyEn} value={bodyEn} onChange={(e) => setBodyEn(e.target.value)} dir="ltr" required />
                <TextField label={t.bodyAr} value={bodyAr} onChange={(e) => setBodyAr(e.target.value)} dir="rtl" required />
                <SelectField
                  label={t.audience}
                  value={String(audience)}
                  onChange={(e) => setAudience(Number(e.target.value))}
                  options={[
                    { value: '1', label: t.audiences[1] ?? 'All' },
                    { value: '2', label: t.audiences[2] ?? 'Developers' },
                    { value: '3', label: t.audiences[3] ?? 'Brokerages' },
                  ]}
                />
                <SelectField
                  label={t.severity}
                  value={String(severity)}
                  onChange={(e) => setSeverity(Number(e.target.value))}
                  options={[
                    { value: '1', label: t.severities[1] ?? 'Info' },
                    { value: '2', label: t.severities[2] ?? 'Important' },
                    { value: '3', label: t.severities[3] ?? 'Maintenance' },
                  ]}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField label={control.startAt} type="datetime-local" dir="ltr" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
                  <TextField label={control.endAt} type="datetime-local" dir="ltr" required min={startsAt} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
                </div>
                <CheckboxField label={t.notifyNow} checked={notifyAudience} onChange={(e) => setNotifyAudience(e.target.checked)} />
                <GlassButton type="submit" className="self-start" disabled={createAnnouncement.busy}>
                  {t.publishBtn}
                </GlassButton>
              </form>
            </GlassCard>
          )}

          <div className="s-stack">
            <QueryView query={announcementsQuery}>
              {(items) =>
                items.length === 0 ? (
                  <GlassCard>
                    <p className="s-sub py-6 text-center">{own.noAnnouncements}</p>
                  </GlassCard>
                ) : (
                  items.map((a) => (
                    <GlassCard key={a.id} className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="s-h2">
                            {ar ? a.titleAr : a.titleEn}
                          </h3>
                          <StatusPill tone={a.severity === 3 ? 'gold' : a.severity === 2 ? 'success' : 'neutral'}>
                            {t.severities[a.severity]}
                          </StatusPill>
                          <StatusPill tone="neutral">{t.audiences[a.audience]}</StatusPill>
                          {Date.parse(a.startsAtUtc) > now && <StatusPill tone="lime">{control.scheduled}</StatusPill>}
                          {a.endsAtUtc && Date.parse(a.endsAtUtc) <= now && <StatusPill>{control.finished}</StatusPill>}
                        </div>
                        {can('platform.announcements.manage') && (
                          <GlassButton
                            size="sm"
                            variant="glass"
                            disabled={deleteAnnouncement.busy}
                            onClick={() => deleteAnnouncement.run(a.id)}
                          >
                            {t.deleteBtn}
                          </GlassButton>
                        )}
                      </div>
                      <p className="text-sm">{ar ? a.bodyAr : a.bodyEn}</p>
                      <p className="s-sub">
                        {formatDate(a.startsAtUtc, locale)}{a.endsAtUtc && ` – ${formatDate(a.endsAtUtc, locale)}`}
                        {a.broadcastRecipientCount > 0 && (
                          <> · {own.reachedCount(a.broadcastRecipientCount)}</>
                        )}
                      </p>
                    </GlassCard>
                  ))
                )
              }
            </QueryView>
          </div>
        </div>
      )}
    </div>
  );
}

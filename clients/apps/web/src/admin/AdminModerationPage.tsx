import { useQuery } from '@tanstack/react-query';
import {
  AnnouncementAudience,
  AnnouncementSeverity,
  formatDate,
  platformAdminApi,
  type ModeratablePostItem,
} from '@yallabroker/core';
import { platformAdminCopy } from '@yallabroker/core/copy';
import {
  GlassButton,
  GlassCard,
  Notice,
  SelectField,
  StatusPill,
  TextField,
  useLocale,
} from '@yallabroker/ui';
import { BellRing, Megaphone, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import {
  ADMIN_ANALYTICS_KEY,
  ADMIN_ANNOUNCEMENTS_KEY,
  ADMIN_MODERATION_HISTORY_KEY,
  ADMIN_MODERATION_POSTS_KEY,
  adminAnnouncementsQuery,
} from './platformAdminQueries';

type Tab = 'posts' | 'history' | 'announcements';

export function AdminModerationPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const t = platformAdminCopy[locale].moderation;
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
        startsAtUtc: new Date().toISOString(),
        endsAtUtc: new Date(Date.now() + 14 * 24 * 3_600_000).toISOString(),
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

  const handlePublishAnnouncement = (e: FormEvent) => {
    e.preventDefault();
    if (!titleEn.trim() || !titleAr.trim() || !bodyEn.trim() || !bodyAr.trim()) return;
    createAnnouncement.run();
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['posts', t.postsTab],
            ['history', t.historyTab],
            ['announcements', t.announcementsTab],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`cursor-pointer rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              tab === id
                ? 'spatial-pill-mint shadow-xs'
                : 'border border-hairline bg-surface text-ink-soft hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {(removeAction.error || createAnnouncement.error || deleteAnnouncement.error) && (
        <Notice tone="danger">
          {removeAction.error || createAnnouncement.error || deleteAnnouncement.error}
        </Notice>
      )}

      {tab === 'posts' && (
        <div className="flex flex-col gap-4">
          <div className="relative max-w-md">
            <Search
              aria-hidden
              className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="w-full rounded-full border border-hairline bg-surface py-2.5 pe-4 ps-10 text-sm text-ink placeholder:text-ink-muted focus:border-emerald-deep focus:outline-none"
            />
          </div>

          {removingPost && (
            <GlassCard className="border-danger/30">
              <h3 className="mb-2 flex items-center gap-2 text-base font-extrabold text-ink">
                <ShieldAlert aria-hidden className="size-4 text-danger" />
                {t.removeBtn}: {removingPost.title}
              </h3>
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (reason.trim().length >= 5) {
                    removeAction.run({ postId: removingPost.postId, why: reason.trim() });
                  }
                }}
              >
                <TextField
                  label={t.reasonLabel}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={t.reasonPlaceholder}
                  required
                />
                <div className="flex gap-2">
                  <GlassButton
                    type="submit"
                    size="sm"
                    disabled={removeAction.busy || reason.trim().length < 5}
                  >
                    <Trash2 aria-hidden className="size-3.5" />
                    {t.confirmRemove}
                  </GlassButton>
                  <GlassButton
                    type="button"
                    size="sm"
                    variant="glass"
                    onClick={() => {
                      setRemovingPost(null);
                      setReason('');
                    }}
                  >
                    {ar ? 'إلغاء' : 'Cancel'}
                  </GlassButton>
                </div>
              </form>
            </GlassCard>
          )}

          <QueryView query={postsQuery}>
            {(page) =>
              page.items.length === 0 ? (
                <GlassCard>
                  <p className="text-sm text-ink-soft">{t.noPosts}</p>
                </GlassCard>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {page.items.map((post) => (
                    <GlassCard key={post.postId} className="flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-deep">{post.developerName}</span>
                          <span className="text-[11px] text-ink-muted">
                            {formatDate(post.publishedAtUtc, locale)}
                          </span>
                        </div>
                        <h3 className="mt-1 text-base font-extrabold text-ink">{post.title}</h3>
                        {post.projectName && (
                          <p className="mt-0.5 text-xs font-semibold text-ink-soft">{post.projectName}</p>
                        )}
                        <p className="mt-2 line-clamp-3 text-sm text-ink-soft">{post.body}</p>
                      </div>
                      {can('platform.posts.moderate_delete') && (
                        <div className="border-t border-hairline pt-3">
                          <GlassButton
                            size="sm"
                            variant="glass"
                            onClick={() => {
                              setRemovingPost(post);
                              setReason('');
                            }}
                          >
                            <Trash2 aria-hidden className="size-3.5 text-danger" />
                            {t.removeBtn}
                          </GlassButton>
                        </div>
                      )}
                    </GlassCard>
                  ))}
                </div>
              )
            }
          </QueryView>
        </div>
      )}

      {tab === 'history' && (
        <GlassCard>
          <QueryView query={historyQuery}>
            {(page) =>
              page.items.length === 0 ? (
                <p className="text-sm text-ink-soft">{t.noHistory}</p>
              ) : (
                <div className="divide-y divide-hairline">
                  {page.items.map((rec) => (
                    <div key={rec.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                      <div>
                        <p className="text-sm font-bold text-ink">{rec.postTitle}</p>
                        <p className="text-xs font-semibold text-emerald-deep">{rec.developerName}</p>
                        <p className="mt-1 text-xs text-ink-soft">{rec.reason}</p>
                      </div>
                      <span className="text-xs text-ink-muted">{formatDate(rec.moderatedAtUtc, locale)}</span>
                    </div>
                  ))}
                </div>
              )
            }
          </QueryView>
        </GlassCard>
      )}

      {tab === 'announcements' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          {can('platform.announcements.manage') && (
            <GlassCard className="xl:col-span-1">
              <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-ink">
                <Megaphone aria-hidden className="size-4 text-emerald-deep" />
                {t.newAnnouncement}
              </h2>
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
                <label className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={notifyAudience}
                    onChange={(e) => setNotifyAudience(e.target.checked)}
                    className="size-4 accent-emerald-deep"
                  />
                  {t.notifyNow}
                </label>
                <GlassButton type="submit" size="sm" disabled={createAnnouncement.busy}>
                  <BellRing aria-hidden className="size-4" />
                  {t.publishBtn}
                </GlassButton>
              </form>
            </GlassCard>
          )}

          <div className="flex flex-col gap-4 xl:col-span-2">
            <QueryView query={announcementsQuery}>
              {(items) =>
                items.length === 0 ? (
                  <GlassCard>
                    <p className="text-sm text-ink-soft">
                      {ar ? 'لا توجد إعلانات إدارية منشورة حالياً.' : 'No platform announcements published yet.'}
                    </p>
                  </GlassCard>
                ) : (
                  items.map((a) => (
                    <GlassCard key={a.id} className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-extrabold text-ink">
                            {ar ? a.titleAr : a.titleEn}
                          </h3>
                          <StatusPill tone={a.severity === 3 ? 'gold' : a.severity === 2 ? 'success' : 'neutral'}>
                            {t.severities[a.severity]}
                          </StatusPill>
                          <StatusPill tone="neutral">{t.audiences[a.audience]}</StatusPill>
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
                      <p className="text-sm text-ink-soft">{ar ? a.bodyAr : a.bodyEn}</p>
                      <p className="text-[11px] font-medium text-ink-muted">
                        {formatDate(a.startsAtUtc, locale)}
                        {a.broadcastRecipientCount > 0 && (
                          <> · {a.broadcastRecipientCount} {ar ? 'مستلم إشعار' : 'notified'}</>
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

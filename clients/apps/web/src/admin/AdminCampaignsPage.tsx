import { useQuery } from '@tanstack/react-query';
import {
  adminBoostPush,
  adminCommunities,
  formatDate,
  paidCampaignExtras,
  platformAdminApi,
  SponsoredCampaignStatus,
  SponsoredTargetType,
  type SponsoredCampaignAdminItem,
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
import {
  BarChart3,
  Download,
  Megaphone,
  Pause,
  Pencil,
  Play,
  Plus,
  Rocket,
  Square,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ADMIN_BOOST_QUOTA_KEY } from '../notifications/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { AdminLaunchBoostPanel } from './AdminLaunchBoostPanel';
import {
  ADMIN_ANALYTICS_KEY,
  ADMIN_CAMPAIGNS_KEY,
  adminEligibleTargetsQuery,
} from './platformAdminQueries';

function toLocalDateTimeInput(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 16);
}

function defaultWindow() {
  const start = new Date();
  const end = new Date(start.getTime() + 7 * 24 * 3_600_000);
  return { start: start.toISOString().slice(0, 16), end: end.toISOString().slice(0, 16) };
}

function statusTone(status: number): 'success' | 'gold' | 'neutral' | 'danger' {
  if (status === SponsoredCampaignStatus.Active) return 'success';
  if (status === SponsoredCampaignStatus.Scheduled || status === SponsoredCampaignStatus.Paused) return 'gold';
  return 'neutral';
}

export function AdminCampaignsPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const t = platformAdminCopy[locale].campaigns;
  const { can } = usePermissions();

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SponsoredCampaignAdminItem | null>(null);
  const [selectedForAnalytics, setSelectedForAnalytics] = useState<string | null>(null);
  const [pushTarget, setPushTarget] = useState<SponsoredCampaignAdminItem | null>(null);
  const [pushEn, setPushEn] = useState('');
  const [pushAr, setPushAr] = useState('');

  const initialDates = defaultWindow();
  const [targetId, setTargetId] = useState('');
  const [pinnedPostId, setPinnedPostId] = useState('');
  const [communityId, setCommunityId] = useState('');
  const [badgeEn, setBadgeEn] = useState('Featured · New Launch');
  const [badgeAr, setBadgeAr] = useState('مميز · إطلاق جديد');
  const [startsAt, setStartsAt] = useState(initialDates.start);
  const [endsAt, setEndsAt] = useState(initialDates.end);
  const [activateImmediately, setActivateImmediately] = useState(true);

  const campaignsQuery = useQuery({
    queryKey: [...ADMIN_CAMPAIGNS_KEY, statusFilter],
    queryFn: () =>
      platformAdminApi.campaigns({
        pageSize: 50,
        status: statusFilter ? Number(statusFilter) : undefined,
      }),
  });

  const eligibleQuery = useQuery({
    ...adminEligibleTargetsQuery,
    enabled: can('platform.campaigns.create') || can('platform.campaigns.edit'),
  });

  const communitiesQuery = useQuery({
    queryKey: ['admin', 'communities'],
    queryFn: () => adminCommunities.list(),
  });

  const analyticsQuery = useQuery({
    queryKey: ['admin', 'campaigns', 'analytics', selectedForAnalytics],
    queryFn: () => platformAdminApi.campaignAnalytics(selectedForAnalytics ?? ''),
    enabled: Boolean(selectedForAnalytics && can('platform.campaigns.analytics.view')),
  });

  const createAction = useAction(
    () =>
      platformAdminApi.createCampaign({
        targetType: SponsoredTargetType.Project,
        targetId,
        pinnedPostId: pinnedPostId || null,
        targetCommunityId: communityId || null,
        badgeLabelEn: badgeEn,
        badgeLabelAr: badgeAr,
        startsAtUtc: new Date(`${startsAt}:00Z`).toISOString(),
        endsAtUtc: new Date(`${endsAt}:00Z`).toISOString(),
        activateImmediately,
      }),
    {
      done: t.createBtn,
      refresh: [ADMIN_CAMPAIGNS_KEY, ADMIN_ANALYTICS_KEY],
      onDone: () => {
        setFormOpen(false);
        setEditing(null);
      },
    },
  );

  const updateAction = useAction(
    (campaignId: string) =>
      platformAdminApi.updateCampaign(campaignId, {
        pinnedPostId: pinnedPostId || null,
        targetCommunityId: communityId || null,
        badgeLabelEn: badgeEn,
        badgeLabelAr: badgeAr,
        startsAtUtc: new Date(`${startsAt}:00Z`).toISOString(),
        endsAtUtc: new Date(`${endsAt}:00Z`).toISOString(),
      }),
    {
      done: t.saveBtn,
      refresh: [ADMIN_CAMPAIGNS_KEY],
      onDone: () => {
        setFormOpen(false);
        setEditing(null);
      },
    },
  );

  const statusAction = useAction(
    ({ id, status }: { id: string; status: number }) => platformAdminApi.updateCampaignStatus(id, status),
    {
      refresh: [ADMIN_CAMPAIGNS_KEY, ADMIN_ANALYTICS_KEY],
    },
  );

  const pushAction = useAction(
    (campaign: SponsoredCampaignAdminItem) =>
      adminBoostPush.dispatch(campaign.id, {
        targetCommunityId: campaign.targetCommunityId,
        customHeadlineEn: pushEn.trim() || null,
        customHeadlineAr: pushAr.trim() || null,
      }),
    {
      done: t.pushSent,
      refresh: [ADMIN_BOOST_QUOTA_KEY],
      onDone: () => {
        setPushTarget(null);
        setPushEn('');
        setPushAr('');
      },
    },
  );

  const selectedProject = eligibleQuery.data?.find((p) => p.projectId === targetId);

  const openCreateForm = () => {
    const w = defaultWindow();
    setEditing(null);
    setTargetId(eligibleQuery.data?.[0]?.projectId ?? '');
    setPinnedPostId('');
    setCommunityId('');
    setBadgeEn('Featured · New Launch');
    setBadgeAr('مميز · إطلاق جديد');
    setStartsAt(w.start);
    setEndsAt(w.end);
    setActivateImmediately(true);
    setFormOpen(true);
  };

  const openEditForm = (item: SponsoredCampaignAdminItem) => {
    setEditing(item);
    setTargetId(item.targetId);
    setPinnedPostId(item.pinnedPostId ?? '');
    setCommunityId(item.targetCommunityId ?? '');
    setBadgeEn(item.badgeLabelEn);
    setBadgeAr(item.badgeLabelAr);
    setStartsAt(toLocalDateTimeInput(item.startsAtUtc));
    setEndsAt(toLocalDateTimeInput(item.endsAtUtc));
    setFormOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (editing) {
      updateAction.run(editing.id);
    } else if (targetId) {
      createAction.run();
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['', '3', '2', '4', '5'] as const).map((code) => (
            <button
              key={code || 'all'}
              type="button"
              onClick={() => setStatusFilter(code)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                statusFilter === code
                  ? 'spatial-pill-mint shadow-xs'
                  : 'border border-hairline bg-surface text-ink-soft hover:text-ink'
              }`}
            >
              {code === '' ? (ar ? 'الكل' : 'All') : t.status[Number(code)]}
            </button>
          ))}
        </div>

        {can('platform.campaigns.create') && (
          <GlassButton size="sm" onClick={openCreateForm}>
            <Plus aria-hidden className="size-4" />
            {t.newCampaign}
          </GlassButton>
        )}
      </div>

      {(createAction.error || updateAction.error || statusAction.error || pushAction.error) && (
        <Notice tone="danger">
          {createAction.error || updateAction.error || statusAction.error || pushAction.error}
        </Notice>
      )}

      {/* Create / Edit Campaign Drawer Card */}
      {formOpen && (
        <GlassCard>
          <h2 className="mb-4 flex items-center gap-2 text-lg font-extrabold text-ink">
            <Rocket aria-hidden className="size-5 text-emerald-deep" />
            {editing ? t.editCampaign : t.newCampaign}
          </h2>
          {!editing && (eligibleQuery.data?.length ?? 0) === 0 ? (
            <Notice tone="gold">{t.noEligible}</Notice>
          ) : (
            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {!editing && (
                <SelectField
                  label={t.projectLabel}
                  value={targetId}
                  onChange={(e) => {
                    setTargetId(e.target.value);
                    setPinnedPostId('');
                  }}
                  options={(eligibleQuery.data ?? []).map((p) => ({
                    value: p.projectId,
                    label: `${p.projectName} · ${p.developerName} (${p.city})`,
                  }))}
                />
              )}

              <SelectField
                label={t.communityLabel}
                value={communityId}
                onChange={(e) => setCommunityId(e.target.value)}
                options={[
                  { value: '', label: ar ? 'بدون تثبيت في مجتمع محدد' : 'No specific community' },
                  ...(communitiesQuery.data ?? [])
                    .filter((c) => c.isActive && !c.isArchived)
                    .map((c) => ({
                      value: c.id,
                      label: ar ? c.nameAr : c.nameEn,
                    })),
                ]}
              />

              <SelectField
                label={t.postLabel}
                value={pinnedPostId}
                onChange={(e) => setPinnedPostId(e.target.value)}
                options={[
                  { value: '', label: ar ? 'بدون منشور مثبّت' : 'No pinned post' },
                  ...(selectedProject?.eligiblePosts ?? []).map((p) => ({
                    value: p.postId,
                    label: p.title,
                  })),
                ]}
              />

              <TextField
                label={t.badgeEnLabel}
                value={badgeEn}
                onChange={(e) => setBadgeEn(e.target.value)}
                dir="ltr"
              />
              <TextField
                label={t.badgeArLabel}
                value={badgeAr}
                onChange={(e) => setBadgeAr(e.target.value)}
                dir="rtl"
              />

              <TextField
                label={t.startsAtLabel}
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                dir="ltr"
                required
              />
              <TextField
                label={t.endsAtLabel}
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                dir="ltr"
                required
              />

              {!editing && (
                <label className="flex items-center gap-2.5 text-sm font-semibold text-ink md:col-span-2">
                  <input
                    type="checkbox"
                    checked={activateImmediately}
                    onChange={(e) => setActivateImmediately(e.target.checked)}
                    className="size-4 accent-emerald-deep"
                  />
                  {t.activateNow}
                </label>
              )}

              <div className="flex flex-wrap gap-2 md:col-span-2">
                <GlassButton type="submit" disabled={createAction.busy || updateAction.busy}>
                  {editing ? t.saveBtn : t.createBtn}
                </GlassButton>
                <GlassButton
                  type="button"
                  variant="glass"
                  onClick={() => {
                    setFormOpen(false);
                    setEditing(null);
                  }}
                >
                  {t.cancelBtn}
                </GlassButton>
              </div>
            </form>
          )}
        </GlassCard>
      )}

      {/* Optional Launch Boost Push Confirmation Card */}
      {pushTarget && (
        <GlassCard className="border-emerald-deep/30">
          <h2 className="mb-2 flex items-center gap-2 text-base font-extrabold text-ink">
            <Megaphone aria-hidden className="size-4 text-emerald-deep" />
            {t.sendPush}: {pushTarget.projectName ?? pushTarget.targetId.slice(0, 8)}
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <TextField
              label={t.pushHeadlineEn}
              value={pushEn}
              onChange={(e) => setPushEn(e.target.value)}
              dir="ltr"
              placeholder={`${pushTarget.badgeLabelEn}: ${pushTarget.projectName ?? ''}`}
            />
            <TextField
              label={t.pushHeadlineAr}
              value={pushAr}
              onChange={(e) => setPushAr(e.target.value)}
              dir="rtl"
              placeholder={`${pushTarget.badgeLabelAr}: ${pushTarget.projectName ?? ''}`}
            />
          </div>
          <div className="mt-4 flex gap-2">
            <GlassButton size="sm" disabled={pushAction.busy} onClick={() => pushAction.run(pushTarget)}>
              <Megaphone aria-hidden className="size-4" />
              {t.sendPush}
            </GlassButton>
            <GlassButton size="sm" variant="glass" onClick={() => setPushTarget(null)}>
              {t.cancelBtn}
            </GlassButton>
          </div>
        </GlassCard>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Campaigns Table / Cards */}
        <div className="flex flex-col gap-4 xl:col-span-2">
          <QueryView query={campaignsQuery}>
            {(page) =>
              page.items.length === 0 ? (
                <GlassCard>
                  <p className="text-sm text-ink-soft">{t.empty}</p>
                </GlassCard>
              ) : (
                <div className="flex flex-col gap-4">
                  {page.items.map((c) => {
                    const ctr =
                      c.ctrPercent ??
                      (c.totalImpressions > 0
                        ? Math.round((c.totalClicks * 10000) / c.totalImpressions) / 100
                        : 0);
                    const paidExtras = paidCampaignExtras(c, t);
                    return (
                      <GlassCard key={c.id} className="flex flex-col gap-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-extrabold text-ink">
                                {c.projectName ?? c.targetId.slice(0, 8)}
                              </h3>
                              <StatusPill tone={statusTone(c.status)}>
                                {t.status[c.status] ?? c.status}
                              </StatusPill>
                              <span className="rounded-full bg-[#F0FBB9] px-2.5 py-0.5 text-[11px] font-bold text-[#222B05]">
                                {ar ? c.badgeLabelAr : c.badgeLabelEn}
                              </span>
                            </div>
                            <p className="mt-1 text-xs font-medium text-ink-soft">
                              {c.developerName ?? c.developerTenantId.slice(0, 8)} ·{' '}
                              {formatDate(c.startsAtUtc, locale)} → {formatDate(c.endsAtUtc, locale)}
                            </p>
                            {paidExtras && (
                              <p className="mt-1 text-xs font-medium text-ink-soft">
                                {`${t.paidByCustomer}: ${paidExtras}`}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-4 text-center">
                            <div>
                              <p className="text-[11px] font-semibold text-ink-muted">{t.impressions}</p>
                              <p className="text-base font-extrabold text-ink tabular-nums">
                                {c.totalImpressions.toLocaleString()}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] font-semibold text-ink-muted">{t.clicks}</p>
                              <p className="text-base font-extrabold text-ink tabular-nums">
                                {c.totalClicks.toLocaleString()}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] font-semibold text-ink-muted">{t.ctr}</p>
                              <p className="text-base font-extrabold text-emerald-deep tabular-nums">
                                {ctr.toFixed(2)}%
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-3">
                          {can('platform.campaigns.activate_stop') &&
                            c.status !== SponsoredCampaignStatus.Active &&
                            c.status !== SponsoredCampaignStatus.Ended && (
                              <GlassButton
                                size="sm"
                                disabled={statusAction.busy}
                                onClick={() =>
                                  statusAction.run({ id: c.id, status: SponsoredCampaignStatus.Active })
                                }
                              >
                                <Play aria-hidden className="size-3.5" />
                                {t.activate}
                              </GlassButton>
                            )}
                          {can('platform.campaigns.activate_stop') &&
                            c.status === SponsoredCampaignStatus.Active && (
                              <GlassButton
                                size="sm"
                                variant="glass"
                                disabled={statusAction.busy}
                                onClick={() =>
                                  statusAction.run({ id: c.id, status: SponsoredCampaignStatus.Paused })
                                }
                              >
                                <Pause aria-hidden className="size-3.5" />
                                {t.pause}
                              </GlassButton>
                            )}
                          {can('platform.campaigns.activate_stop') &&
                            c.status !== SponsoredCampaignStatus.Ended && (
                              <GlassButton
                                size="sm"
                                variant="glass"
                                disabled={statusAction.busy}
                                onClick={() =>
                                  statusAction.run({ id: c.id, status: SponsoredCampaignStatus.Ended })
                                }
                              >
                                <Square aria-hidden className="size-3.5" />
                                {t.end}
                              </GlassButton>
                            )}
                          {can('platform.campaigns.edit') &&
                            c.status !== SponsoredCampaignStatus.Ended && (
                              <GlassButton size="sm" variant="glass" onClick={() => openEditForm(c)}>
                                <Pencil aria-hidden className="size-3.5" />
                                {t.editCampaign}
                              </GlassButton>
                            )}
                          {can('platform.campaigns.activate_stop') &&
                            c.status === SponsoredCampaignStatus.Active && (
                              <GlassButton size="sm" variant="glass" onClick={() => setPushTarget(c)}>
                                <Megaphone aria-hidden className="size-3.5" />
                                {t.sendPush}
                              </GlassButton>
                            )}
                          {can('platform.campaigns.analytics.view') && (
                            <GlassButton
                              size="sm"
                              variant="glass"
                              onClick={() =>
                                setSelectedForAnalytics((cur) => (cur === c.id ? null : c.id))
                              }
                            >
                              <BarChart3 aria-hidden className="size-3.5" />
                              {t.analyticsTitle}
                            </GlassButton>
                          )}
                        </div>
                      </GlassCard>
                    );
                  })}
                </div>
              )
            }
          </QueryView>

          {/* Daily Analytics Breakdown & Safe CSV Export */}
          {selectedForAnalytics && (
            <GlassCard>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-ink">{t.analyticsTitle}</h2>
                <a
                  href={platformAdminApi.campaignAnalyticsCsvUrl(selectedForAnalytics)}
                  download
                  className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 py-1.5 text-xs font-bold text-ink hover:bg-surface-muted"
                >
                  <Download aria-hidden className="size-3.5" />
                  {t.exportCsv}
                </a>
              </div>
              <QueryView query={analyticsQuery}>
                {(analytics) =>
                  analytics.dailySeries.length === 0 ? (
                    <p className="text-xs text-ink-soft">
                      {ar ? 'لا توجد مشاهدات مسجلة بعد لهذه الحملة.' : 'No daily impressions recorded yet.'}
                    </p>
                  ) : (
                    <div role="region" aria-label={t.analyticsTitle} tabIndex={0} className="overflow-x-auto">
                      <table className="w-full text-start text-xs">
                        <thead>
                          <tr className="border-b border-hairline text-ink-muted">
                            <th className="py-2 text-start font-bold">{t.dateUtc}</th>
                            <th className="py-2 text-start font-bold">{t.impressions}</th>
                            <th className="py-2 text-start font-bold">{t.clicks}</th>
                            <th className="py-2 text-start font-bold">{t.ctr}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-hairline tabular-nums">
                          {analytics.dailySeries.map((pt) => (
                            <tr key={pt.dateUtc}>
                              <td className="py-2 font-mono" dir="ltr">{pt.dateUtc}</td>
                              <td className="py-2 font-bold">{pt.impressions.toLocaleString()}</td>
                              <td className="py-2 font-bold">{pt.clicks.toLocaleString()}</td>
                              <td className="py-2 font-bold text-emerald-deep">{pt.ctrPercent.toFixed(2)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                }
              </QueryView>
            </GlassCard>
          )}
        </div>

        {/* Right Rail: Anti-Spam Daily Push Quota & Recent Dispatches (Phase 10 Engine) */}
        <div className="flex flex-col gap-4">
          <AdminLaunchBoostPanel />
        </div>
      </div>
    </div>
  );
}

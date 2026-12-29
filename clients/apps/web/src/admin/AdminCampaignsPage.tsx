import { useQuery } from '@tanstack/react-query';
import {
  adminBoostPush,
  adminCommunities,
  formatDay,
  paidCampaignExtras,
  platformAdminApi,
  SponsoredCampaignStatus,
  SponsoredTargetType,
  type SponsoredCampaignAdminItem,
} from '@yallabroker/core';
import { platformAdminCopy } from '@yallabroker/core/copy';
import { EmptyState, GlassButton, GlassCard, Modal, Notice, Pairs, SelectField, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { BarChart3, Download, Megaphone, Pencil, Plus } from '@yallabroker/ui/icons';
import { useState, type FormEvent } from 'react';
import { ADMIN_BOOST_QUOTA_KEY } from '../notifications/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { AdminLaunchBoostPanel } from './AdminLaunchBoostPanel';
import { adminHomeCopy } from './copy';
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

function statusTone(status: number): 'success' | 'gold' | 'neutral' {
  if (status === SponsoredCampaignStatus.Active) return 'success';
  if (status === SponsoredCampaignStatus.Scheduled || status === SponsoredCampaignStatus.Paused) return 'gold';
  return 'neutral';
}

export function AdminCampaignsPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const own = adminHomeCopy[locale];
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

  const error = statusAction.error ?? (formOpen || pushTarget ? null : (createAction.error ?? updateAction.error ?? pushAction.error));
  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  return (
    <div className="s-row">
      <div className="s-hd mb-0">
        <div className="s-chips">
          {(['', '3', '2', '4', '5'] as const).map((code) => (
            <button key={code || 'all'} type="button" className="s-pill s-sm" aria-pressed={statusFilter === code} onClick={() => setStatusFilter(code)}>
              {code === '' ? own.all : t.status[Number(code)]}
            </button>
          ))}
        </div>
        {can('platform.campaigns.create') && (
          <GlassButton onClick={openCreateForm}>
            <Plus aria-hidden className="size-4" />
            {t.newCampaign}
          </GlassButton>
        )}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      <AdminLaunchBoostPanel />

      <QueryView query={campaignsQuery}>
        {(page) =>
          page.items.length === 0 ? (
            <EmptyState title={t.empty} icon={<Megaphone className="size-7" />} />
          ) : (
            <div className="s-row s-g3">
              {page.items.map((c) => {
                const ctr = c.ctrPercent ?? (c.totalImpressions > 0 ? Math.round((c.totalClicks * 10_000) / c.totalImpressions) / 100 : 0);
                const paidExtras = paidCampaignExtras(c, t);
                const ended = c.status === SponsoredCampaignStatus.Ended;
                const active = c.status === SponsoredCampaignStatus.Active;
                const setStatus = (status: number) => statusAction.run({ id: c.id, status });
                return (
                  <GlassCard key={c.id} className="flex flex-col gap-3">
                    <div className="s-chips">
                      <StatusPill tone={statusTone(c.status)}>{t.status[c.status] ?? c.status}</StatusPill>
                      <StatusPill tone="vip">{ar ? c.badgeLabelAr : c.badgeLabelEn}</StatusPill>
                    </div>
                    <div>
                      <h3 className="s-h2 wrap-anywhere"><bdi>{c.projectName ?? c.targetId.slice(0, 8)}</bdi></h3>
                      <p className="s-sub">
                        <bdi>{c.developerName ?? c.developerTenantId.slice(0, 8)}</bdi> · {formatDay(c.startsAtUtc, locale)} – {formatDay(c.endsAtUtc, locale)}
                      </p>
                    </div>
                    {paidExtras && <p className="s-note">{`${t.paidByCustomer}: ${paidExtras}`}</p>}
                    <Pairs
                      columns={3}
                      items={[
                        { label: t.impressions, value: c.totalImpressions.toLocaleString('en-US') },
                        { label: t.clicks, value: c.totalClicks.toLocaleString('en-US') },
                        { label: t.ctr, value: <bdi dir="ltr">{`${ctr.toFixed(1)}%`}</bdi> },
                      ]}
                    />
                    <div className="s-chips mt-auto">
                      {can('platform.campaigns.activate_stop') && !ended && (
                        <>
                          {active ? (
                            <>
                              <GlassButton size="sm" onClick={() => setPushTarget(c)}>{t.sendPush}</GlassButton>
                              <GlassButton size="sm" variant="glass" disabled={statusAction.busy} onClick={() => setStatus(SponsoredCampaignStatus.Paused)}>{t.pause}</GlassButton>
                            </>
                          ) : (
                            <GlassButton size="sm" disabled={statusAction.busy} onClick={() => setStatus(SponsoredCampaignStatus.Active)}>{t.activate}</GlassButton>
                          )}
                          <GlassButton size="sm" variant="glass" className="text-danger" disabled={statusAction.busy} onClick={() => setStatus(SponsoredCampaignStatus.Ended)}>{t.end}</GlassButton>
                        </>
                      )}
                      {can('platform.campaigns.edit') && !ended && (
                        <GlassButton size="sm" variant="glass" aria-label={`${t.editCampaign}: ${c.projectName ?? ''}`} title={t.editCampaign} onClick={() => openEditForm(c)}>
                          <Pencil aria-hidden className="size-4" />
                        </GlassButton>
                      )}
                      {can('platform.campaigns.analytics.view') && (
                        <GlassButton size="sm" variant="glass" aria-label={`${t.analyticsTitle}: ${c.projectName ?? ''}`} title={t.analyticsTitle} onClick={() => setSelectedForAnalytics(c.id)}>
                          <BarChart3 aria-hidden className="size-4" />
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

      {formOpen && (
        <Modal open size="wide" onClose={closeForm} closeLabel={t.cancelBtn} title={editing ? t.editCampaign : t.newCampaign}>
          {(createAction.error ?? updateAction.error) && <Notice tone="danger">{createAction.error ?? updateAction.error}</Notice>}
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
                  { value: '', label: own.noTarget },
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
                  { value: '', label: own.noPost },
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
                <label className="flex items-center gap-2.5 text-sm text-ink md:col-span-2">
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
        </Modal>
      )}

      {pushTarget && (
        <Modal open size="wide" onClose={() => setPushTarget(null)} closeLabel={t.cancelBtn} title={`${t.sendPush}: ${pushTarget.projectName ?? ''}`}>
          <div className="grid gap-4">
            {pushAction.error && <Notice tone="danger">{pushAction.error}</Notice>}
            <TextField label={t.pushHeadlineAr} value={pushAr} onChange={(event) => setPushAr(event.target.value)} dir="rtl" placeholder={`${pushTarget.badgeLabelAr}: ${pushTarget.projectName ?? ''}`} />
            <TextField label={t.pushHeadlineEn} value={pushEn} onChange={(event) => setPushEn(event.target.value)} dir="ltr" placeholder={`${pushTarget.badgeLabelEn}: ${pushTarget.projectName ?? ''}`} />
            <GlassButton className="justify-self-start" disabled={pushAction.busy} onClick={() => pushAction.run(pushTarget)}>{t.sendPush}</GlassButton>
          </div>
        </Modal>
      )}

      {selectedForAnalytics && (
        <Modal open size="wide" onClose={() => setSelectedForAnalytics(null)} closeLabel={t.cancelBtn} title={t.analyticsTitle}>
          <a href={platformAdminApi.campaignAnalyticsCsvUrl(selectedForAnalytics)} download className="s-pill s-sm mb-3 inline-flex">
            <Download aria-hidden className="size-4" />
            {t.exportCsv}
          </a>
              <QueryView query={analyticsQuery}>
                {(analytics) =>
                  analytics.dailySeries.length === 0 ? (
                    <p className="s-sub py-6 text-center">
                      {own.noDays}
                    </p>
                  ) : (
                    <div role="region" aria-label={t.analyticsTitle} tabIndex={0} className="overflow-x-auto">
                      <table className="s-table">
                        <thead>
                          <tr>
                            <th scope="col">{t.dateUtc}</th>
                            <th scope="col">{t.impressions}</th>
                            <th scope="col">{t.clicks}</th>
                            <th scope="col">{t.ctr}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analytics.dailySeries.map((pt) => (
                            <tr key={pt.dateUtc}>
                              <td>{formatDay(pt.dateUtc, locale)}</td>
                              <td>{pt.impressions.toLocaleString('en-US')}</td>
                              <td>{pt.clicks.toLocaleString('en-US')}</td>
                              <td>{pt.ctrPercent.toFixed(2)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                }
              </QueryView>
        </Modal>
      )}
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { CompanyStatus, errorMessage } from '@yallabroker/core';
import { adminCopy, platformAdminCopy } from '@yallabroker/core/copy';
import {
  BentoGrid,
  GlassButton,
  GlassCard,
  Notice,
  StatCard,
  StatusPill,
  useLocale,
} from '@yallabroker/ui';
import {
  Activity,
  BadgeCheck,
  Building2,
  Megaphone,
  MessageSquare,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Link } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { CompanyTable } from './CompanyTable';
import { adminAnalyticsQuery } from './platformAdminQueries';

const QUEUE = { status: CompanyStatus.Pending, pageSize: 5 };
const RETRY_LABEL = { en: 'Try again', ar: 'حاول مرة أخرى' } as const;

function StatValue({ value, loading }: { value?: number | string; loading: boolean }) {
  if (loading && value === undefined) {
    return (
      <span
        aria-hidden
        className="inline-block h-9 w-16 animate-pulse rounded-input bg-current/15 align-middle motion-reduce:animate-none"
      />
    );
  }
  return <span className="tabular-nums">{value ?? '–'}</span>;
}

export function AdminOverviewPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const t = adminCopy[locale];
  const pt = platformAdminCopy[locale];
  const { can } = usePermissions();

  const analytics = useQuery({
    ...adminAnalyticsQuery,
    enabled: can('platform.analytics.view'),
  });

  const data = analytics.data;
  const maxDayEvents = Math.max(
    1,
    ...(data?.last7DaysActivity.map((d) => d.auditEventsCount) ?? [1]),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusPill className="whitespace-normal" tone="success">
          <ShieldCheck aria-hidden className="size-3.5" />
          {pt.neutralityBadge}
        </StatusPill>
        {data && (
          <StatusPill tone={data.failedWebhooksDlqCount > 0 || data.failedOutboxCount > 0 ? 'gold' : 'neutral'}>
            <Activity aria-hidden className="size-3.5" />
            {pt.overview.dlqAlert(data.failedWebhooksDlqCount, data.failedOutboxCount)}
          </StatusPill>
        )}
      </div>

      {analytics.isError && (
        <Notice
          tone="danger"
          action={
            <GlassButton variant="glass" size="sm" onClick={() => void analytics.refetch()}>
              {RETRY_LABEL[locale]}
            </GlassButton>
          }
        >
          {errorMessage(analytics.error, locale)}
        </Notice>
      )}

      <BentoGrid className="md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          hero
          icon={BadgeCheck}
          label={pt.overview.activeCompanies}
          value={
            <StatValue
              value={data ? data.activeDevelopers + data.activeBrokerages : undefined}
              loading={analytics.isPending}
            />
          }
          note={
            data
              ? pt.overview.activeSplit(
                  data.activeDevelopers,
                  data.activeBrokerages,
                  data.platformVipBrokerages,
                )
              : t.stats.pendingNote
          }
        />
        <StatCard
          icon={Building2}
          label={pt.overview.publishedInventory}
          value={<StatValue value={data?.publishedUnits} loading={analytics.isPending} />}
          note={
            data
              ? pt.overview.inventorySplit(data.publishedProjects, data.publishedUnits, data.availableUnits)
              : '–'
          }
        />
        <StatCard
          icon={MessageSquare}
          label={pt.overview.liveActivity}
          value={<StatValue value={data?.activeConversations} loading={analytics.isPending} />}
          note={
            data
              ? pt.overview.activitySplit(data.activeConversations, data.totalLeads, data.totalDeals)
              : '–'
          }
        />
        <StatCard
          icon={Rocket}
          label={pt.overview.campaignsPulse}
          value={<StatValue value={data?.activeCampaigns} loading={analytics.isPending} />}
          note={
            data
              ? pt.overview.campaignsSplit(
                  data.activeCampaigns,
                  data.totalCampaignImpressions,
                  data.totalCampaignClicks,
                )
              : '–'
          }
        />
      </BentoGrid>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* 7-Day Live Activity Pulse */}
        <GlassCard className="xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-ink">{pt.overview.activity7dTitle}</h2>
            {data && (
              <span className="text-xs font-semibold text-ink-soft tabular-nums">
                {ar
                  ? `${data.totalCompanyEmployees} موظف · ${data.activeBrokers} بروكر · ${data.activePlatformAdmins} مسؤول`
                  : `${data.totalCompanyEmployees} staff · ${data.activeBrokers} brokers · ${data.activePlatformAdmins} admins`}
              </span>
            )}
          </div>
          {analytics.isPending ? (
            <div className="grid h-36 grid-cols-7 items-end gap-3">
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <div key={n} className="h-20 animate-pulse rounded-2xl bg-surface-muted motion-reduce:animate-none" />
              ))}
            </div>
          ) : (
            <div className="grid h-40 grid-cols-7 items-end gap-3 pt-4">
              {(data?.last7DaysActivity ?? []).map((day) => {
                const pct = Math.max(12, Math.round((day.auditEventsCount / maxDayEvents) * 100));
                return (
                  <div key={day.dateUtc} className="flex h-full flex-col items-center justify-end gap-2">
                    <span className="text-[11px] font-bold text-ink tabular-nums">
                      {day.auditEventsCount}
                    </span>
                    <div className="relative flex h-24 w-full max-w-12 items-end overflow-hidden rounded-2xl bg-surface-muted">
                      <div
                        className="w-full rounded-2xl bg-gradient-to-t from-[#005136] to-[#65FAC3] transition-all"
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-ink-muted tabular-nums" dir="ltr">
                      {day.dateUtc.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </GlassCard>

        {/* Control Center Quick Shortcuts */}
        <GlassCard className="flex flex-col gap-3">
          <h2 className="text-base font-extrabold text-ink">{pt.overview.quickLinks}</h2>
          <div className="grid grid-cols-1 gap-2.5">
            {can('platform.campaigns.view') && (
              <Link
                to="/admin/campaigns"
                className="flex items-center justify-between rounded-2xl border border-hairline bg-surface-muted/70 px-4 py-3 text-sm font-bold text-ink transition-all hover:-translate-y-0.5 hover:bg-surface"
              >
                <span className="flex items-center gap-2.5">
                  <Rocket aria-hidden className="size-4 text-emerald-deep" />
                  {pt.campaigns.title}
                </span>
                <span className="rounded-full bg-[#BEF9E3] px-2 py-0.5 text-xs font-extrabold text-[#002C14] tabular-nums">
                  {data?.activeCampaigns ?? 0}
                </span>
              </Link>
            )}
            {can('platform.posts.view') && (
              <Link
                to="/admin/moderation"
                className="flex items-center justify-between rounded-2xl border border-hairline bg-surface-muted/70 px-4 py-3 text-sm font-bold text-ink transition-all hover:-translate-y-0.5 hover:bg-surface"
              >
                <span className="flex items-center gap-2.5">
                  <Megaphone aria-hidden className="size-4 text-emerald-deep" />
                  {ar ? 'مراقبة المحتوى والإعلانات' : 'Moderation & Announcements'}
                </span>
                <span className="rounded-full bg-[#DBD5FB] px-2 py-0.5 text-xs font-extrabold text-[#1C1347] tabular-nums">
                  {data?.publishedPosts ?? 0}
                </span>
              </Link>
            )}
            {can('platform.users.view') && (
              <Link
                to="/admin/staff"
                className="flex items-center justify-between rounded-2xl border border-hairline bg-surface-muted/70 px-4 py-3 text-sm font-bold text-ink transition-all hover:-translate-y-0.5 hover:bg-surface"
              >
                <span className="flex items-center gap-2.5">
                  <Users aria-hidden className="size-4 text-emerald-deep" />
                  {ar ? 'مسؤولو المنصة والأدوار' : 'Staff & Custom Roles'}
                </span>
                <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-ink-soft tabular-nums">
                  {data?.activePlatformAdmins ?? 1}
                </span>
              </Link>
            )}
            {can('platform.audit.view') && (
              <Link
                to="/admin/system"
                className="flex items-center justify-between rounded-2xl border border-hairline bg-surface-muted/70 px-4 py-3 text-sm font-bold text-ink transition-all hover:-translate-y-0.5 hover:bg-surface"
              >
                <span className="flex items-center gap-2.5">
                  <ShieldAlert aria-hidden className="size-4 text-emerald-deep" />
                  {ar ? 'النظام والـ DLQ وسجل التدقيق' : 'System Health, DLQ & Audit'}
                </span>
                <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-ink-soft tabular-nums">
                  {data?.failedWebhooksDlqCount ?? 0}
                </span>
              </Link>
            )}
          </div>
        </GlassCard>
      </div>

      {/* Pending Verification Queue */}
      <GlassCard>
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold">{pt.overview.pendingQueue}</h2>
            {data && (
              <StatusPill tone={data.pendingCompanies > 0 ? 'gold' : 'success'}>
                {data.pendingCompanies} {ar ? 'قيد الانتظار' : 'pending'} · {data.underReviewCompanies}{' '}
                {ar ? 'قيد المراجعة' : 'in review'}
              </StatusPill>
            )}
          </div>
          <Link to="/admin/verification" className="text-sm font-semibold text-emerald-deep hover:underline">
            {t.viewAll}
          </Link>
        </div>
        <CompanyTable label={t.queue} filter={QUEUE} />
      </GlassCard>
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { formatDate, type BrokerageTeamSummary } from '@yallabroker/core';
import { brokerageCopy, marketplaceCopy } from '@yallabroker/core/copy';
import {
  BentoGrid,
  buttonClass,
  cn,
  EmeraldHeroCard,
  GlassCard,
  StatusPill,
  useLocale,
} from '@yallabroker/ui';
import {
  Activity,
  ArrowUpRight,
  Bell,
  Bookmark,
  Briefcase,
  Building2,
  Compass,
  Crown,
  MessageSquare,
  Percent,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { brokerageOverviewQuery, brokerageTeamActivityQuery } from './queries';

export function BrokerageOverviewPage() {
  const { locale } = useLocale();
  const t = brokerageCopy[locale];
  const mkt = marketplaceCopy[locale];
  const { can } = usePermissions();
  const overview = useQuery(brokerageOverviewQuery);

  return (
    <QueryView query={overview}>
      {(data) => {
        const totalSaved = data.mySavedProjectsCount + data.mySavedUnitsCount;
        return (
          <div className="flex flex-col gap-6">
            <EmeraldHeroCard className="flex flex-col gap-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {data.isPlatformVip ? (
                      <StatusPill tone="gold">
                        <Crown aria-hidden className="size-3.5" />
                        {mkt.verifiedVipBadge}
                      </StatusPill>
                    ) : (
                      <StatusPill tone="success">
                        <ShieldCheck aria-hidden className="size-3.5" />
                        {t.overview.verifiedBadge}
                      </StatusPill>
                    )}
                    <StatusPill>{t.team.scopeLabels[data.effectiveDataScope] ?? ''}</StatusPill>
                  </div>
                  <h2 className="text-2xl font-extrabold sm:text-3xl">{data.companyName}</h2>
                  <p className="max-w-2xl text-sm text-mint-tint">{t.overview.heroSubtitle}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Link to="/portal/marketplace" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                  <Compass aria-hidden className="size-4" />
                  {t.overview.quickActions.exploreMarketplace}
                </Link>
                <Link to="/portal/workspace" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                  <Briefcase aria-hidden className="size-4" />
                  {t.overview.quickActions.myWorkspace}
                </Link>
                {can('marketplace.saved.manage') && (
                  <Link to="/portal/saved" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                    <Bookmark aria-hidden className="size-4" />
                    {t.overview.quickActions.savedItems}
                  </Link>
                )}
                {can('company.profile.view') && (
                  <Link to="/portal/brokerage/profile" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                    <Building2 aria-hidden className="size-4" />
                    {t.overview.quickActions.companyProfile}
                  </Link>
                )}
                {can('broker_chat.view') && (
                  <Link to="/portal/chat" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                    <MessageSquare aria-hidden className="size-4" />
                    {locale === 'ar' ? 'المحادثات والـ AI' : 'Messages & AI'}
                  </Link>
                )}
                {can('pipeline.leads.view') && (
                  <Link to="/portal/pipeline" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                    <Briefcase aria-hidden className="size-4" />
                    {locale === 'ar' ? 'خط أعمالي (CIL)' : 'My Business Pipeline'}
                  </Link>
                )}
                <Link to="/notifications" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                  <Bell aria-hidden className="size-4" />
                  {t.overview.quickActions.alerts}
                </Link>
              </div>
            </EmeraldHeroCard>

            <BentoGrid className="grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
              <KpiCard icon={Building2} label={t.overview.kpis.followedDevelopers} value={data.myFollowedDevelopersCount} />
              <KpiCard icon={Compass} label={t.overview.kpis.projectsDiscovered} value={data.totalProjectsDiscovered} />
              <KpiCard icon={Bookmark} label={t.overview.kpis.savedItems} value={totalSaved} />
              <KpiCard icon={Percent} label={t.overview.kpis.activeOffers} value={data.activeOffersCount} />
              <KpiCard icon={Bell} label={t.overview.kpis.unreadAlerts} value={data.unreadNotificationsCount} highlight={data.unreadNotificationsCount > 0} />
              <KpiCard
                icon={Briefcase}
                label={t.overview.kpis.myLeads}
                value={data.myLeadsCount}
                hint={locale === 'ar' ? `${data.myDealsCount} صفقة نشطة` : `${data.myDealsCount} active deals`}
              />
            </BentoGrid>

            <div className="grid gap-6 lg:grid-cols-3">
              <GlassCard className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold">{t.overview.sections.followedDevelopers}</h3>
                  <Link to="/portal/marketplace" className="text-xs font-semibold text-emerald-deep hover:underline">
                    {t.overview.quickActions.exploreMarketplace}
                  </Link>
                </div>
                {data.followedDevelopers.length === 0 ? (
                  <p className="py-6 text-sm text-ink-soft">{t.overview.empty.followed}</p>
                ) : (
                  <div className="divide-y divide-hairline">
                    {data.followedDevelopers.map((dev) => (
                      <Link
                        key={dev.developerId}
                        to={`/portal/marketplace/developers/${dev.developerId}`}
                        className="flex items-center justify-between gap-2 py-2.5 text-sm transition-colors hover:text-emerald-deep"
                      >
                        <span className="truncate font-semibold">{dev.developerName}</span>
                        <ArrowUpRight aria-hidden className="size-4 shrink-0 rtl:-scale-x-100" />
                      </Link>
                    ))}
                  </div>
                )}
              </GlassCard>

              <GlassCard className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold">{t.overview.sections.latestNotifications}</h3>
                  <Link to="/notifications" className="text-xs font-semibold text-emerald-deep hover:underline">
                    {t.overview.quickActions.alerts}
                  </Link>
                </div>
                {data.latestNotifications.length === 0 ? (
                  <p className="py-6 text-sm text-ink-soft">{t.overview.empty.notifications}</p>
                ) : (
                  <div className="divide-y divide-hairline">
                    {data.latestNotifications.map((item) => (
                      <Link
                        key={item.id}
                        to={item.deepLink || '/notifications'}
                        className="flex flex-col gap-1 py-2.5 transition-colors hover:text-emerald-deep"
                      >
                        <span className={cn('text-sm wrap-anywhere', !item.isRead && 'font-bold')}>
                          {locale === 'ar' ? item.titleAr : item.titleEn}
                        </span>
                        <span className="text-xs text-ink-soft">{formatDate(item.createdAtUtc, locale)}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </GlassCard>

              <GlassCard className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-base font-extrabold">
                    <Activity aria-hidden className="size-4 text-emerald-deep" />
                    {t.overview.sections.myRecentActivity}
                  </h3>
                  <Link to="/portal/workspace" className="text-xs font-semibold text-emerald-deep hover:underline">
                    {t.overview.quickActions.myWorkspace}
                  </Link>
                </div>
                {data.myRecentActivity.length === 0 ? (
                  <p className="py-6 text-sm text-ink-soft">{t.overview.empty.activity}</p>
                ) : (
                  <ol className="divide-y divide-hairline">
                    {data.myRecentActivity.map((act) => (
                      <li key={act.id} className="flex flex-col gap-0.5 py-2.5 text-sm">
                        <span className="font-medium wrap-anywhere">{act.summary}</span>
                        <span className="text-xs text-ink-soft">{formatDate(act.occurredAtUtc, locale)}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </GlassCard>
            </div>

            {data.teamSummary && <TeamSupervisionSection initialSummary={data.teamSummary} />}
          </div>
        );
      }}
    </QueryView>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
  highlight = false,
}: {
  icon: typeof Building2;
  label: string;
  value: number;
  hint?: string;
  highlight?: boolean;
}) {
  return (
    <GlassCard className={cn('flex flex-col gap-2', highlight && 'border-emerald-deep/40')}>
      <div className="flex items-center justify-between text-ink-soft">
        <span className="text-xs font-semibold">{label}</span>
        <Icon aria-hidden className="size-4 text-emerald-deep" />
      </div>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      {hint && <span className="text-[11px] text-ink-soft">{hint}</span>}
    </GlassCard>
  );
}

function TeamSupervisionSection({ initialSummary }: { initialSummary: BrokerageTeamSummary }) {
  const { locale } = useLocale();
  const t = brokerageCopy[locale];
  const [selectedUserId, setSelectedUserId] = useState<string>('');

  const filtered = useQuery({
    ...brokerageTeamActivityQuery(selectedUserId || undefined),
    enabled: selectedUserId !== '',
  });
  const activeSummary = selectedUserId && filtered.data ? filtered.data : initialSummary;

  return (
    <GlassCard className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Users aria-hidden className="size-5 text-emerald-deep" />
          <h3 className="text-lg font-extrabold">{t.overview.sections.teamSupervision}</h3>
          <StatusPill tone="success">{t.team.scopeLabels[activeSummary.appliedDataScope] ?? ''}</StatusPill>
          <StatusPill>{t.team.scopedMembers(initialSummary.scopedMembersCount)}</StatusPill>
          <StatusPill>{t.team.last7DaysActions(activeSummary.recentActivitiesLast7Days)}</StatusPill>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
          <span>{t.team.columns.member}</span>
          <select
            className="rounded-panel border border-hairline bg-canvas px-3 py-1.5 text-sm text-ink"
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
          >
            <option value="">{t.team.allMembers}</option>
            {initialSummary.members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.fullName}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b border-hairline text-xs text-ink-soft">
              <th className="py-2 pe-4 text-start font-semibold">{t.team.columns.member}</th>
              <th className="py-2 pe-4 text-start font-semibold">{t.team.columns.team}</th>
              <th className="py-2 pe-4 text-start font-semibold">{t.team.columns.follows}</th>
              <th className="py-2 pe-4 text-start font-semibold">{t.team.columns.saved}</th>
              <th className="py-2 text-start font-semibold">{t.team.columns.actions7d}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {activeSummary.members.map((member) => (
              <tr key={member.userId}>
                <td className="py-2.5 pe-4">
                  <div className="font-semibold">{member.fullName}</div>
                  <div className="text-xs text-ink-soft">{member.jobTitle}</div>
                </td>
                <td className="py-2.5 pe-4 text-ink-soft">{member.teamName ?? t.team.unassignedTeam}</td>
                <td className="py-2.5 pe-4 tabular-nums">{member.followedDevelopersCount}</td>
                <td className="py-2.5 pe-4 tabular-nums">
                  {member.savedProjectsCount + member.savedUnitsCount}
                </td>
                <td className="py-2.5 font-bold text-emerald-deep tabular-nums">{member.recentActivityCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {activeSummary.recentActivity.length === 0 ? (
        <p className="text-sm text-ink-soft">{t.overview.empty.teamActivity}</p>
      ) : (
        <ol className="divide-y divide-hairline border-t border-hairline pt-2">
          {activeSummary.recentActivity.slice(0, 8).map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div className="min-w-0">
                <span className="font-semibold text-emerald-deep">{item.actorName}</span>{' '}
                <span className="text-ink-soft wrap-anywhere">— {item.summary}</span>
              </div>
              <span className="text-xs text-ink-soft">{formatDate(item.occurredAtUtc, locale)}</span>
            </li>
          ))}
        </ol>
      )}
    </GlassCard>
  );
}

import { useQuery } from '@tanstack/react-query';
import { formatDate, type BrokerageTeamSummary } from '@yallabroker/core';
import { brokerageCopy, marketplaceCopy } from '@yallabroker/core/copy';
import {
  buttonClass,
  GlassCard,
  StatusPill,
  useLocale,
} from '@yallabroker/ui';
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  Bookmark,
  BookOpen,
  Briefcase,
  Building2,
  Coins,
  Compass,
  Crown,
  MessageSquare,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { PINTEREST_ARCHITECTURE } from '../spatial/demoMedia';
import {
  SpatialCommandDashboard,
  type SpatialFrostedControlItem,
  type SpatialProjectCardItem,
  type SpatialTimelineEvent,
} from '../spatial/SpatialCommandDashboard';
import { brokerageOverviewQuery, brokerageTeamActivityQuery } from './queries';

function formatClock(iso: string, locale: 'ar' | 'en') {
  try {
    return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return '09:00';
  }
}

export function BrokerageOverviewPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const t = brokerageCopy[locale];
  const mkt = marketplaceCopy[locale];
  const { can } = usePermissions();
  const navigate = useNavigate();
  const overview = useQuery(brokerageOverviewQuery);
  const [devPinState, setDevPinState] = useState<Record<string, boolean>>({});

  return (
    <QueryView query={overview}>
      {(data) => {
        const totalSaved = data.mySavedProjectsCount + data.mySavedUnitsCount;
        const discoveryPct =
          data.totalApprovedDevelopers > 0
            ? Math.min(100, Math.max(22, Math.round((data.myFollowedDevelopersCount / data.totalApprovedDevelopers) * 100)))
            : 60;
        const dealMomentumPct =
          data.myLeadsCount > 0
            ? Math.min(100, Math.max(25, Math.round((data.myDealsCount / data.myLeadsCount) * 100)))
            : Math.min(100, Math.max(35, totalSaved * 8));

        const stageSlides = [
          {
            id: 'floor1' as const,
            imageUrl: PINTEREST_ARCHITECTURE.villaGoldenSunset,
            alt: ar ? 'بالم كريست — القاهرة الجديدة' : 'Palm Crest East · New Cairo',
            caption: ar
              ? 'Palm Crest East · التجمع الخامس — إطلاق متاح الآن'
              : 'Palm Crest East · New Cairo — Live Inventory',
            badge: ar ? 'أحدث إطلاق في السوق' : 'Featured Launch',
          },
          {
            id: 'floor2' as const,
            imageUrl: PINTEREST_ARCHITECTURE.coastalInfinitySea,
            alt: ar ? 'سيدي كوف — رأس الحكمة' : 'Sidi Cove · Ras El Hekma',
            caption: ar
              ? 'Sidi Cove Ras El Hekma · فيلات وشاليهات صف أول بحر'
              : 'Sidi Cove Ras El Hekma · Direct Sea Villas & Chalets',
            badge: ar ? 'إطلاق مبكر حصري VIP' : 'VIP Early Access',
          },
          {
            id: 'terrace' as const,
            imageUrl: PINTEREST_ARCHITECTURE.hubCurvedAtrium,
            alt: ar ? 'كريست بيزنس هب — الشيخ زايد' : 'Crest Business Hub · Sheikh Zayed',
            caption: ar
              ? 'Crest Business Hub · مكاتب إدارية وعيادات بالشيخ زايد'
              : 'Crest Business Hub · Sheikh Zayed Smart Offices',
            badge: ar ? 'عروض خاصة نشطة' : 'Active Special Offers',
          },
        ] as const;

        const developerCards: SpatialProjectCardItem[] =
          data.followedDevelopers.length > 0
            ? data.followedDevelopers.slice(0, 2).map((dev, idx) => ({
                id: dev.developerId,
                title: dev.developerName,
                subtitle: `${dev.countryCode} · ${ar ? 'مطور متابَع' : 'Followed'}`,
                imageUrl:
                  idx === 0
                    ? PINTEREST_ARCHITECTURE.villaGlassPavilion
                    : PINTEREST_ARCHITECTURE.coastalArchedLanterns,
                active: devPinState[dev.developerId] ?? true,
                accent: idx === 0 ? 'mint' : 'sky',
                onToggle: (checked) =>
                  setDevPinState((prev) => ({ ...prev, [dev.developerId]: checked })),
                onOpen: () => void navigate(`/portal/marketplace/developers/${dev.developerId}`),
              }))
            : [
                {
                  id: 'discover-devs',
                  title: t.overview.quickActions.exploreMarketplace,
                  subtitle: ar
                    ? `${data.totalProjectsDiscovered} مشروع منشور`
                    : `${data.totalProjectsDiscovered} published projects`,
                  imageUrl: PINTEREST_ARCHITECTURE.villaGoldenSunset,
                  active: true,
                  accent: 'mint',
                  onToggle: () => void navigate('/portal/marketplace'),
                  onOpen: () => void navigate('/portal/marketplace'),
                },
              ];

        const frostedControls: SpatialFrostedControlItem[] = [
          {
            id: 'broker-pipeline',
            title: ar ? 'خط الأعمال والصفقات' : 'Business Pipeline',
            subtitle: ar
              ? `${data.myLeadsCount} عميل · ${data.myDealsCount} صفقة`
              : `${data.myLeadsCount} leads · ${data.myDealsCount} deals`,
            metricLabel: ar ? `${totalSaved} محفوظ` : `${totalSaved} saved`,
            gaugeValue: dealMomentumPct,
            gaugeTone: 'mint',
            primaryAction: {
              label: ar ? 'فتح خط الأعمال (CIL)' : 'Open Business Pipeline',
              icon: <TrendingUp aria-hidden className="size-3.5" />,
              onClick: () =>
                void navigate(can('pipeline.leads.view') ? '/portal/pipeline' : '/portal/workspace'),
            },
            secondaryAction: {
              label: t.overview.quickActions.savedItems,
              icon: <Bookmark aria-hidden className="size-3.5" />,
              onClick: () => void navigate('/portal/saved'),
            },
          },
          {
            id: 'broker-discovery',
            title: ar ? 'السوق والعروض النشطة' : 'Market & VIP Offers',
            subtitle: ar
              ? `${data.totalProjectsDiscovered} مشروع · ${data.activeOffersCount} عرض`
              : `${data.totalProjectsDiscovered} projects · ${data.activeOffersCount} offers`,
            metricLabel: ar
              ? `${data.unreadNotificationsCount} تنبيه`
              : `${data.unreadNotificationsCount} alerts`,
            gaugeValue: discoveryPct,
            gaugeTone: 'lavender',
            primaryAction: {
              label: t.overview.quickActions.exploreMarketplace,
              icon: <Compass aria-hidden className="size-3.5" />,
              onClick: () => void navigate('/portal/marketplace'),
            },
            secondaryAction: {
              label: ar ? 'محادثات الذكاء الاصطناعي' : 'AI Developer Chats',
              icon: <MessageSquare aria-hidden className="size-3.5" />,
              onClick: () => void navigate('/portal/chat'),
            },
          },
        ];

        const timelineEvents: SpatialTimelineEvent[] = [
          ...data.myRecentActivity.slice(0, 4).map((act, idx) => ({
            id: `act-${act.id}`,
            timeLabel: formatClock(act.occurredAtUtc, locale),
            title: act.actorName,
            detail: act.summary,
            href: '/portal/workspace',
            highlighted: idx === 0,
          })),
          ...data.latestNotifications.slice(0, 2).map((n) => ({
            id: `notif-${n.id}`,
            timeLabel: formatClock(n.createdAtUtc, locale),
            title: ar ? n.titleAr : n.titleEn,
            detail: formatDate(n.createdAtUtc, locale),
            href: n.deepLink || '/notifications',
            highlighted: false,
          })),
        ].slice(0, 5);

        const members =
          data.teamSummary?.members.map((m) => ({
            id: m.userId,
            name: m.fullName,
            role: m.jobTitle,
          })) ?? [{ id: data.companyId, name: data.companyName, role: 'VIP' }];

        return (
          <SpatialCommandDashboard
            stageTitle={data.companyName}
            stageSubtitle={t.overview.heroSubtitle}
            floorTabs={[
              { id: 'floor1', label: ar ? 'القاهرة الجديدة' : 'New Cairo' },
              { id: 'floor2', label: ar ? 'الساحل الشمالي VIP' : 'North Coast VIP' },
              { id: 'terrace', label: ar ? 'الشيخ زايد الإداري' : 'Business Hub' },
            ]}
            stageSlides={stageSlides}
            topSectionLabel={t.overview.sections.followedDevelopers}
            topSectionCount={data.myFollowedDevelopersCount}
            topSectionActionHref="/portal/marketplace"
            projectCards={developerCards}
            bottomSectionLabel={ar ? 'أداء البروكر' : 'Broker Telemetry'}
            bottomSectionCount={2}
            bottomSectionActionHref="/portal/workspace"
            frostedControls={frostedControls}
            hotspots={[
              {
                id: 'broker-ai',
                tone: 'lime',
                label: ar ? 'المحادثات الفورية والـ AI' : 'AI Agent Chats',
                metric: ar
                  ? `${data.myConversationsCount} محادثة`
                  : `${data.myConversationsCount} chats`,
                detail: ar
                  ? 'تواصل فوراً مع المساعد الذكي لكل مطور للتحقق من الأسعار والتوفر وحجز عميلك.'
                  : 'Chat directly with each developer’s isolated AI Agent for live inventory & prices.',
                actionLabel: ar ? 'فتح المحادثات' : 'Open Chat',
                onAction: () => void navigate('/portal/chat'),
                icon: <MessageSquare aria-hidden className="size-4.5" />,
              },
              {
                id: 'broker-leads',
                tone: 'lavender',
                label: t.overview.kpis.myLeads,
                metric: ar
                  ? `${data.myLeadsCount} عميل · ${data.myDealsCount} صفقة`
                  : `${data.myLeadsCount} leads · ${data.myDealsCount} deals`,
                detail: ar
                  ? 'تتبع تسجيل العملاء (CIL) بتوقيت موثق ومراحل الصفقات والعمولات في مكان واحد.'
                  : 'Track timestamped CIL leads, deal stages, and payouts from a unified pipeline.',
                actionLabel: ar ? 'خط أعمالي (CIL)' : 'My Pipeline',
                onAction: () =>
                  void navigate(can('pipeline.leads.view') ? '/portal/pipeline' : '/portal/workspace'),
                icon: <Briefcase aria-hidden className="size-4.5" />,
              },
              {
                id: 'broker-market',
                tone: 'mint',
                label: t.overview.kpis.projectsDiscovered,
                metric: ar
                  ? `${data.totalProjectsDiscovered} مشروع`
                  : `${data.totalProjectsDiscovered} projects`,
                detail: ar
                  ? `${data.activeOffersCount} عرض خاص نشط · ${totalSaved} عناصر محفوظة.`
                  : `${data.activeOffersCount} active special offers · ${totalSaved} saved items.`,
                actionLabel: t.overview.quickActions.exploreMarketplace,
                onAction: () => void navigate('/portal/marketplace'),
                icon: <Compass aria-hidden className="size-4.5" />,
              },
            ]}
            inspectorEyebrow={t.team.scopeLabels[data.effectiveDataScope] ?? (ar ? 'شركة التسويق' : 'Brokerage')}
            inspectorTitle={ar ? 'غرفة عمليات البروكر' : 'Brokerage Command'}
            inspectorBadge={
              data.isPlatformVip ? (
                <StatusPill tone="gold">
                  <Crown aria-hidden className="size-3.5" />
                  {mkt.verifiedVipBadge}
                </StatusPill>
              ) : (
                <StatusPill tone="success">
                  <ShieldCheck aria-hidden className="size-3.5" />
                  {t.overview.verifiedBadge}
                </StatusPill>
              )
            }
            membersLabel={ar ? 'فريق التسويق' : 'Members'}
            members={members}
            extraMembersCount={Math.max(0, (data.teamSummary?.scopedMembersCount ?? members.length) - 4)}
            membersHref={can('team.view') ? '/portal/team' : undefined}
            activityLabel={t.overview.sections.myRecentActivity}
            timelineEvents={timelineEvents}
            emptyTimelineText={t.overview.empty.activity}
            quickLinks={
              <>
                <Link to="/portal/marketplace" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                  <Compass aria-hidden className="size-3.5" />
                  {t.overview.quickActions.exploreMarketplace}
                </Link>
                <Link to="/portal/workspace" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                  <Briefcase aria-hidden className="size-3.5" />
                  {t.overview.quickActions.myWorkspace}
                </Link>
                {can('pipeline.leads.view') && (
                  <Link to="/portal/pipeline" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                    <TrendingUp aria-hidden className="size-3.5" />
                    {ar ? 'خط أعمالي (CIL)' : 'My Business Pipeline'}
                  </Link>
                )}
                {can('pipeline.commissions.view') && (
                  <Link to="/portal/commissions" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                    <Coins aria-hidden className="size-3.5" />
                    {ar ? 'عمولاتي' : 'Commissions'}
                  </Link>
                )}
                <Link to="/portal/knowledge" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                  <BookOpen aria-hidden className="size-3.5" />
                  {ar ? 'مركز المعرفة' : 'Knowledge'}
                </Link>
                {can('reports.view') && (
                  <Link to="/portal/reports" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                    <BarChart3 aria-hidden className="size-3.5" />
                    {ar ? 'التقارير' : 'Reports'}
                  </Link>
                )}
                <Link to="/notifications" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                  <Bell aria-hidden className="size-3.5" />
                  {t.overview.quickActions.alerts}
                </Link>
              </>
            }
            belowFold={
              <>
                {data.followedDevelopers.length > 0 && (
                  <GlassCard className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-base font-extrabold text-ink">
                        <Building2 aria-hidden className="size-4 text-ink-soft" />
                        {t.overview.sections.followedDevelopers}
                      </h3>
                      <Link
                        to="/portal/marketplace"
                        className="text-xs font-bold text-ink-soft hover:text-ink"
                      >
                        {t.overview.quickActions.exploreMarketplace}
                      </Link>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {data.followedDevelopers.map((dev) => (
                        <Link
                          key={dev.developerId}
                          to={`/portal/marketplace/developers/${dev.developerId}`}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-hairline bg-surface-muted/60 p-3 text-sm font-semibold text-ink transition-all hover:-translate-y-0.5 hover:bg-surface"
                        >
                          <img
                            src={PINTEREST_ARCHITECTURE.villaGlassPavilion}
                            alt={dev.developerName}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="size-10 shrink-0 rounded-xl object-cover"
                          />
                          <span className="min-w-0 flex-1 truncate">{dev.developerName}</span>
                          <ArrowUpRight aria-hidden className="size-4 shrink-0 text-ink-soft rtl:-scale-x-100" />
                        </Link>
                      ))}
                    </div>
                  </GlassCard>
                )}

                {data.teamSummary && <TeamSupervisionSection initialSummary={data.teamSummary} />}
              </>
            }
          />
        );
      }}
    </QueryView>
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
          <Users aria-hidden className="size-5 text-ink" />
          <h3 className="text-lg font-extrabold text-ink">{t.overview.sections.teamSupervision}</h3>
          <StatusPill tone="success">{t.team.scopeLabels[activeSummary.appliedDataScope] ?? ''}</StatusPill>
          <StatusPill>{t.team.scopedMembers(initialSummary.scopedMembersCount)}</StatusPill>
          <StatusPill>{t.team.last7DaysActions(activeSummary.recentActivitiesLast7Days)}</StatusPill>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
          <span>{t.team.columns.member}</span>
          <select
            className="rounded-full border border-hairline bg-surface-muted px-3.5 py-1.5 text-sm text-ink"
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
              <th className="py-2.5 pe-4 text-start font-semibold">{t.team.columns.member}</th>
              <th className="py-2.5 pe-4 text-start font-semibold">{t.team.columns.team}</th>
              <th className="py-2.5 pe-4 text-start font-semibold">{t.team.columns.follows}</th>
              <th className="py-2.5 pe-4 text-start font-semibold">{t.team.columns.saved}</th>
              <th className="py-2.5 text-start font-semibold">{t.team.columns.actions7d}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {activeSummary.members.map((member) => (
              <tr key={member.userId} className="transition-colors hover:bg-surface-muted/40">
                <td className="py-2.5 pe-4">
                  <div className="font-semibold text-ink">{member.fullName}</div>
                  <div className="text-xs text-ink-soft">{member.jobTitle}</div>
                </td>
                <td className="py-2.5 pe-4 text-ink-soft">{member.teamName ?? t.team.unassignedTeam}</td>
                <td className="py-2.5 pe-4 tabular-nums">{member.followedDevelopersCount}</td>
                <td className="py-2.5 pe-4 tabular-nums">
                  {member.savedProjectsCount + member.savedUnitsCount}
                </td>
                <td className="py-2.5 font-extrabold text-ink tabular-nums">{member.recentActivityCount}</td>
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
                <span className="font-bold text-ink">{item.actorName}</span>{' '}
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

import { useQuery } from '@tanstack/react-query';
import { formatAgo, formatMoney, type RecentChange } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import {
  buttonClass,
  DataTable,
  GlassCard,
  StatusPill,
  useLocale,
} from '@yallabroker/ui';
import {
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  Coins,
  Crown,
  FileSpreadsheet,
  FolderKanban,
  Handshake,
  Lock,
  ShieldCheck,
  Unlock,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import {
  PINTEREST_ARCHITECTURE,
  resolveProjectGallery,
  resolveProjectPhoto,
} from '../spatial/demoMedia';
import {
  SpatialCommandDashboard,
  type SpatialFrostedControlItem,
  type SpatialProjectCardItem,
  type SpatialTimelineEvent,
} from '../spatial/SpatialCommandDashboard';
import { membersQuery } from '../team/queries';
import { UnitStatusPill } from './pills';
import { overviewQuery, projectsQuery } from './queries';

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

export function OverviewPage() {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const navigate = useNavigate();
  const user = useUser();

  const overview = useQuery(overviewQuery);
  const projects = useQuery(projectsQuery);
  const members = useQuery({ ...membersQuery(''), enabled: can('team.view') });

  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null);

  return (
    <QueryView query={overview}>
      {(data) => {
        const totalUnits =
          data.units.available + data.units.reserved + data.units.sold + data.units.suspended;
        const availabilityPct =
          totalUnits > 0 ? Math.round((data.units.available / totalUnits) * 100) : 64;
        const totalDeals = data.totalDeals ?? 0;
        const totalLeads = data.totalLeads ?? 0;
        const conversionPct =
          totalLeads > 0
            ? Math.min(100, Math.max(18, Math.round((totalDeals / totalLeads) * 100)))
            : 45;

        const projectList = projects.data ?? [];
        const activeProject =
          projectList.find((p) => p.id === focusedProjectId) ?? projectList[0];

        const [img1, img2, img3] = activeProject
          ? resolveProjectGallery(activeProject.id)
          : [
              PINTEREST_ARCHITECTURE.villaHeroTwilight,
              PINTEREST_ARCHITECTURE.compoundWarmLouvers,
              PINTEREST_ARCHITECTURE.interiorPenthouseCove,
            ];

        const stageSlides = [
          {
            id: 'floor1' as const,
            imageUrl: img1,
            alt: activeProject?.name ?? (ar ? 'الواجهة المعمارية الرئيسية' : 'Signature architectural facade'),
            caption: activeProject
              ? `${activeProject.name} · ${activeProject.district} (${activeProject.availableCount} ${ar ? 'متاح' : 'available'})`
              : ar
                ? 'واجهة المشروع الرئيسية · إضاءة معمارية'
                : 'Signature Exterior · Architectural Lighting',
            badge: activeProject?.fromPrice
              ? `${ar ? 'يبدأ من' : 'From'} ${formatMoney(activeProject.fromPrice, locale, true)}`
              : ar
                ? 'مخزون حي متزامن'
                : 'Live Synced Inventory',
          },
          {
            id: 'floor2' as const,
            imageUrl: img2,
            alt: ar ? 'العمارات السكنية والحدائق' : 'Contemporary residences & gardens',
            caption: ar
              ? `${activeProject?.name ?? 'المشروع'} · نماذج الوحدات وخصوصية VIP`
              : `${activeProject?.name ?? 'Portfolio'} · Units & Dual-VIP Controls`,
            badge: ar
              ? `${data.earlyAccessItems} وحدات إطلاق مبكر VIP`
              : `${data.earlyAccessItems} VIP Early Access`,
          },
          {
            id: 'terrace' as const,
            imageUrl: img3,
            alt: ar ? 'التشطيبات الداخلية الفاخرة' : 'Sunlit luxury interior & lounge',
            caption: ar
              ? `بنتهاوس وتشطيبات فاخرة · ${totalLeads} عميل CIL · ${totalDeals} صفقة`
              : `Luxury Interiors · ${totalLeads} CIL Leads · ${totalDeals} Deals`,
            badge: ar ? 'مساعد AI معزول نشط' : 'Isolated AI Agent Live',
          },
        ] as const;

        const projectCards: SpatialProjectCardItem[] =
          projectList.length > 0
            ? projectList.slice(0, 3).map((proj, idx) => {
                const isSelected = activeProject ? proj.id === activeProject.id : idx === 0;
                return {
                  id: proj.id,
                  title: proj.name,
                  subtitle: ar
                    ? `${proj.availableCount} متاح · ${proj.district}`
                    : `${proj.availableCount} avail · ${proj.district}`,
                  imageUrl: resolveProjectPhoto(proj.id, proj.type),
                  active: isSelected,
                  accent: idx === 0 ? 'sky' : 'stone',
                  onToggle: () => setFocusedProjectId(proj.id),
                  onOpen: () => void navigate(`/portal/projects/${proj.id}`),
                };
              })
            : [
                {
                  id: 'catalog-projects',
                  title: t.overview.projects,
                  subtitle: t.overview.publishedNote(data.publishedProjects),
                  imageUrl: PINTEREST_ARCHITECTURE.villaHeroTwilight,
                  active: true,
                  accent: 'sky',
                  onToggle: () => void navigate('/portal/projects'),
                  onOpen: () => void navigate('/portal/projects'),
                },
                {
                  id: 'vip-partners',
                  title: ar ? 'شركاء VIP الخاصون' : 'Private VIP Partners',
                  subtitle: t.overview.partners(data.vipPartners),
                  imageUrl: PINTEREST_ARCHITECTURE.coastalInfinitySea,
                  active: data.vipPartners > 0,
                  accent: 'lavender',
                  onToggle: () => void navigate('/portal/partners'),
                  onOpen: () => void navigate('/portal/partners'),
                },
              ];

        const frostedControls: SpatialFrostedControlItem[] = [
          {
            id: 'inventory-control',
            title: ar ? 'مخزون الوحدات المتاح' : 'Available Inventory',
            subtitle: `${data.units.available.toLocaleString('en-US')} / ${totalUnits.toLocaleString('en-US')} · ${formatMoney(data.availableValue, locale, true)}`,
            metricLabel: ar ? `${data.units.reserved} محجوز` : `${data.units.reserved} reserved`,
            gaugeValue: availabilityPct,
            gaugeTone: 'mint',
            primaryAction: {
              label: ar ? 'فتح المشروعات والوحدات' : 'Open Projects & Units',
              icon: <Unlock aria-hidden className="size-3.5" />,
              onClick: () => void navigate('/portal/projects'),
            },
            secondaryAction: {
              label: ar ? 'تحديث Excel الذكي بالـ AI' : 'Smart AI Excel Import',
              icon: <FileSpreadsheet aria-hidden className="size-3.5" />,
              onClick: () =>
                void navigate(
                  activeProject ? `/portal/projects/${activeProject.id}/import` : '/portal/projects',
                ),
            },
          },
          {
            id: 'vip-crm-control',
            title: ar ? 'الصفقات وحصرية VIP' : 'VIP & Deal Velocity',
            subtitle: ar
              ? `${totalLeads} عميل CIL · ${totalDeals} صفقة`
              : `${totalLeads} CIL leads · ${totalDeals} deals`,
            metricLabel: ar
              ? `${data.earlyAccessItems} VIP مبكر`
              : `${data.earlyAccessItems} VIP early`,
            gaugeValue: conversionPct,
            gaugeTone: 'lavender',
            primaryAction: {
              label: ar ? 'إدارة الصفقات' : 'Manage Deals',
              icon: <Lock aria-hidden className="size-3.5" />,
              onClick: () => void navigate(can('deals.view') ? '/portal/crm/deals' : '/portal/partners'),
            },
            secondaryAction: {
              label: ar ? 'شركاء VIP' : 'VIP Partners',
              icon: <Crown aria-hidden className="size-3.5" />,
              onClick: () => void navigate('/portal/partners'),
            },
          },
        ];

        const timelineEvents: SpatialTimelineEvent[] = data.recentChanges
          .slice(0, 5)
          .map((chg, idx) => ({
            id: `${chg.projectName}-${chg.unitCode}-${chg.changedAtUtc}-${idx}`,
            timeLabel: formatClock(chg.changedAtUtc, locale),
            title: `${chg.unitCode} · ${chg.projectName}`,
            detail:
              chg.newPrice !== null
                ? ar
                  ? `تحديث السعر إلى ${formatMoney(chg.newPrice, locale)}`
                  : `Price updated to ${formatMoney(chg.newPrice, locale)}`
                : ar
                  ? `تغيير حالة الوحدة · ${formatAgo(chg.changedAtUtc, locale)}`
                  : `Unit status changed · ${formatAgo(chg.changedAtUtc, locale)}`,
            href: '/portal/projects',
            highlighted: idx === 0,
          }));

        const activeMembers = (members.data ?? []).map((m) => ({
          id: m.membershipId,
          name: m.fullName,
          role: m.jobTitle,
        }));
        const memberList =
          activeMembers.length > 0
            ? activeMembers
            : [{ id: user.userId, name: user.fullName, role: ar ? 'مالك الشركة' : 'Owner' }];

        return (
          <SpatialCommandDashboard
            stageTitle={activeProject?.name ?? user.companyName ?? t.overview.projects}
            stageSubtitle={
              activeProject
                ? `${activeProject.city} · ${activeProject.district}`
                : t.overview.availableNote(formatMoney(data.availableValue, locale, true))
            }
            floorTabs={[
              { id: 'floor1', label: ar ? 'الواجهة والمسبح' : 'Exterior & Pool' },
              { id: 'floor2', label: ar ? 'المباني والوحدات' : 'Residences & VIP' },
              { id: 'terrace', label: ar ? 'التشطيبات الداخلية' : 'Luxury Interiors' },
            ]}
            stageSlides={stageSlides}
            topSectionLabel={ar ? 'المشروعات النشطة' : 'Active Projects'}
            topSectionCount={data.projects}
            topSectionActionHref="/portal/projects"
            projectCards={projectCards}
            bottomSectionLabel={ar ? 'التحكم المباشر' : 'Live Controls'}
            bottomSectionCount={2}
            bottomSectionActionHref="/portal/partners"
            frostedControls={frostedControls}
            hotspots={[
              {
                id: 'ai-chats',
                tone: 'lime',
                label: ar ? 'المساعد الذكي والمحادثات' : 'AI Concierge & Chats',
                metric: ar
                  ? `${data.activeAiConversations ?? 0} محادثة نشطة`
                  : `${data.activeAiConversations ?? 0} active chats`,
                detail: ar
                  ? `${data.waitingForHumanConversations ?? 0} بانتظار تدخل بشري · ${data.humanActiveConversations ?? 0} قيد الرد المباشر.`
                  : `${data.waitingForHumanConversations ?? 0} waiting for human takeover · ${data.humanActiveConversations ?? 0} live agent sessions.`,
                actionLabel: ar ? 'فتح لوحة المحادثات' : 'Open Live Chat',
                onAction: () => void navigate('/portal/chat/dashboard'),
                icon: <Bot aria-hidden className="size-4.5" />,
              },
              {
                id: 'vip-deals',
                tone: 'lavender',
                label: ar ? 'العملاء والصفقات (CIL)' : 'CIL Leads & Deals',
                metric: ar
                  ? `${totalLeads} عميل · ${totalDeals} صفقة`
                  : `${totalLeads} leads · ${totalDeals} deals`,
                detail: ar
                  ? `${data.pendingLeads ?? 0} عميل قيد المراجعة · ${data.completedDeals ?? 0} صفقة مباعة بنجاح.`
                  : `${data.pendingLeads ?? 0} pending review · ${data.completedDeals ?? 0} closed-won deals.`,
                actionLabel: ar ? 'عرض الصفقات والعملاء' : 'Inspect CRM Deals',
                onAction: () => void navigate(can('deals.view') ? '/portal/crm/deals' : '/portal/crm/leads'),
                icon: <Handshake aria-hidden className="size-4.5" />,
              },
              {
                id: 'inventory-pool',
                tone: 'mint',
                label: ar ? 'المخزون المتاح والأسعار' : 'Available Inventory',
                metric: `${data.units.available.toLocaleString('en-US')} ${ar ? 'وحدة' : 'units'}`,
                detail: t.overview.availableNote(formatMoney(data.availableValue, locale, true)),
                actionLabel: ar ? 'إدارة الوحدات والأسعار' : 'Manage Units',
                onAction: () => void navigate('/portal/projects'),
                icon: <Building2 aria-hidden className="size-4.5" />,
              },
            ]}
            inspectorEyebrow={user.companyName ?? (ar ? 'شركة التطوير' : 'Developer')}
            inspectorTitle={ar ? 'غرفة عمليات المطور' : 'Developer Command'}
            inspectorBadge={
              <>
                <StatusPill tone="success">
                  <ShieldCheck aria-hidden className="size-3.5" />
                  {ar ? 'مطور معتمد' : 'Verified Developer'}
                </StatusPill>
                <StatusPill tone="gold">
                  <Crown aria-hidden className="size-3.5" />
                  {t.overview.partners(data.vipPartners)}
                </StatusPill>
              </>
            }
            membersLabel={ar ? 'فريق العمل' : 'Members'}
            members={memberList}
            extraMembersCount={Math.max(0, memberList.length - 4)}
            membersHref={can('team.view') ? '/portal/team' : undefined}
            activityLabel={ar ? 'سجل التحديثات الحية' : 'Activity'}
            timelineEvents={timelineEvents}
            emptyTimelineText={t.overview.noRecent}
            quickLinks={
              <>
                <Link to="/portal/projects" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                  <FolderKanban aria-hidden className="size-3.5" />
                  {t.overview.projects} ({data.projects})
                </Link>
                {can('leads.view') && (
                  <Link to="/portal/crm/leads" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                    <UserPlus aria-hidden className="size-3.5" />
                    {ar ? `العملاء (${totalLeads})` : `CIL Leads (${totalLeads})`}
                  </Link>
                )}
                {can('commissions.view') && (
                  <Link to="/portal/commissions" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                    <Coins aria-hidden className="size-3.5" />
                    {ar ? 'العمولات' : 'Commissions'}
                  </Link>
                )}
                {can('knowledge.view') && (
                  <Link to="/portal/knowledge" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                    <BookOpen aria-hidden className="size-3.5" />
                    {ar ? 'مركز المعرفة' : 'Knowledge Center'}
                  </Link>
                )}
                {can('reports.view') && (
                  <Link to="/portal/reports" className={buttonClass({ variant: 'glass', size: 'sm' })}>
                    <BarChart3 aria-hidden className="size-3.5" />
                    {ar ? 'التقارير الحية' : 'Live Reports'}
                  </Link>
                )}
              </>
            }
            belowFold={
              data.recentChanges.length > 0 ? (
                <GlassCard>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold text-ink">{t.overview.recent}</h2>
                    <Link
                      to="/portal/projects"
                      className="text-xs font-bold text-ink-soft transition-colors hover:text-ink"
                    >
                      {ar ? 'عرض جميع الوحدات ←' : 'All units →'}
                    </Link>
                  </div>
                  <DataTable
                    label={t.overview.recent}
                    rows={data.recentChanges}
                    rowKey={(row) =>
                      `${row.projectName}-${row.unitCode}-${row.changedAtUtc}-${row.newStatus}`
                    }
                    columns={[
                      {
                        key: 'unit',
                        header: t.unit,
                        cell: (row) => (
                          <bdi dir="ltr" className="font-bold">
                            {row.unitCode}
                          </bdi>
                        ),
                      },
                      { key: 'project', header: t.project, cell: (row) => row.projectName },
                      { key: 'change', header: t.import.changes, cell: (row) => <Change row={row} /> },
                      {
                        key: 'when',
                        header: t.when,
                        cell: (row) => (
                          <span className="text-ink-soft">{formatAgo(row.changedAtUtc, locale)}</span>
                        ),
                      },
                    ]}
                  />
                </GlassCard>
              ) : undefined
            }
          />
        );
      }}
    </QueryView>
  );
}

function Change({ row }: { row: RecentChange }) {
  const { locale } = useLocale();
  if (row.newStatus !== null) return <UnitStatusPill status={row.newStatus} />;
  return (
    <span className="tabular-nums">
      <del className="text-ink-soft">{formatMoney(row.oldPrice ?? 0, locale)}</del>{' '}
      <ins className="font-bold no-underline">{formatMoney(row.newPrice ?? 0, locale)}</ins>
    </span>
  );
}

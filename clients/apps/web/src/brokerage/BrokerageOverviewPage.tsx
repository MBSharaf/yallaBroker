import { useQuery } from '@tanstack/react-query';
import { DealStatus, formatAgo, formatMoney, LeadStatus, resolveUrl, type BrokerageOverview, type MarketplaceProjectCard } from '@yallabroker/core';
import { activityText, formatTimeRemaining } from '@yallabroker/core/copy';
import { Bars, BigFigure, buttonClass, DataTable, EmptyState, Funnel, Pairs, StatusPill, useLocale, Who } from '@yallabroker/ui';
import { Building2 } from '@yallabroker/ui/icons';
import { Link } from 'react-router';
import { MyPlanCard } from '../billing/MyPlanCard';
import { commissionsRecordsQuery } from '../commissions/queries';
import { crmPipelineQuery } from '../crm/queries';
import { Need } from '../developer/OverviewPage';
import { lastMonths, monthKey } from '../developer/home/months';
import { AskButton } from '../marketplace/MarketCards';
import { projectsSearchQuery } from '../marketplace/queries';
import { UpgradeCard } from '../portal/PlanGate';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { Scene } from '../spatial/Scene';
import { brokerHomeCopy } from './home/copy';
import { brokerageOverviewQuery } from './queries';

const SHOWN = 4;

export function BrokerageOverviewPage() {
  const { locale } = useLocale();
  const t = brokerHomeCopy[locale];
  const { can, locked } = usePermissions();
  const teamClosed = can('team.activity.view') && locked('team_supervision');
  const overview = useQuery(brokerageOverviewQuery);
  const mayRegister = can('pipeline.leads.view');
  const updates = useQuery({ ...crmPipelineQuery({ leadStatus: LeadStatus.UpdateRequested }), enabled: mayRegister }).data?.leads.totalCount ?? 0;
  const viewings = useQuery({ ...crmPipelineQuery({ dealStatus: DealStatus.Viewing }), enabled: mayRegister }).data?.deals.totalCount ?? 0;

  return (
    <QueryView query={overview} shape="page">
      {(data) => (
        <>
          <MarketHero overview={data} />
          <section className="s-row s-g3" aria-label={t.needLabel}>
            {mayRegister && <Need count={updates} title={t.updates} text={t.updatesText} action={t.updatesAction} to="/portal/pipeline" warm />}
            {mayRegister && <Need count={viewings} title={t.viewings} text={t.viewingsText} action={t.viewingsAction} to="/portal/pipeline?tab=deals" />}
            {can('marketplace.saved.manage') && (
              <Need count={data.mySavedUnitsCount + data.mySavedProjectsCount} title={t.saved} text={t.savedText} action={t.savedAction} to="/portal/saved" />
            )}
          </section>
          <MyPlanCard />
          <section className="s-row s-g3">
            {can('pipeline.commissions.view') && <CommissionBars />}
            {mayRegister && <ClientsJourney />}
            {data.teamSummary ? <TeamTable team={data.teamSummary} /> : teamClosed ? <UpgradeCard feature="team_supervision" /> : <Activity items={data.myRecentActivity} />}
          </section>
          {(data.teamSummary || teamClosed) && <Activity items={data.teamSummary?.recentActivity ?? data.myRecentActivity} />}
        </>
      )}
    </QueryView>
  );
}

/** The project a VIP company sees before others, or else the newest one on the market. */
function MarketHero({ overview }: { overview: BrokerageOverview }) {
  const { locale } = useLocale();
  const t = brokerHomeCopy[locale];
  const early = useQuery(projectsSearchQuery({ earlyAccessOnly: true, pageSize: 1 }));
  const newest = useQuery(projectsSearchQuery({ sortBy: 'newest', pageSize: 1 }));
  const project: MarketplaceProjectCard | undefined = early.data?.items[0] ?? newest.data?.items[0];

  if (!early.isPending && !newest.isPending && !project) {
    return <EmptyState title={t.noProjects} text={t.noProjectsText} icon={<Building2 className="size-7" />} />;
  }
  return (
    <section className="s-hero s-cine slim" aria-busy={!project}>
      <Scene src={project?.coverImageUrl && resolveUrl(project.coverImageUrl)} />
      <div className="s-hero-text">
        {project && (
          <>
            <div className="s-hero-top">
              <StatusPill tone={project.isEarlyAccessActive ? 'vip' : 'success'}>{project.isEarlyAccessActive ? 'VIP' : t.newest}</StatusPill>
              <div>
                <h2 className="s-title">{project.isEarlyAccessActive ? t.early(project.name) : <bdi>{project.name}</bdi>}</h2>
                <p className="s-sub mt-1">
                  {project.isEarlyAccessActive && project.earlyAccessEndsAtUtc
                    ? t.earlyText(formatTimeRemaining(project.earlyAccessEndsAtUtc, locale) ?? '')
                    : `${project.district}${locale === 'ar' ? '، ' : ', '}${project.city}`}
                </p>
              </div>
              {project.fromPrice !== null && <BigFigure label={t.from} value={formatMoney(project.fromPrice, locale, true)} />}
            </div>
            <div className="s-hero-glass">
              <Pairs
                className="w-full"
                items={[
                  { label: t.units, value: project.availableUnitsCount ?? t.noNumber },
                  { label: t.offers, value: project.activeOfferCount },
                ]}
              />
              <div className="s-chips mt-auto pt-1">
                <Link to={`/portal/marketplace/projects/${project.id}`} className={buttonClass()}>{t.seeUnits}</Link>
                <AskButton about={{ developerTenantId: project.developerId, projectId: project.id }} />
              </div>
            </div>
          </>
        )}
      </div>
      <div className="s-card">
        <h2 className="s-h2 mb-3">{t.news}</h2>
        {overview.latestNotifications.length === 0 ? (
          <>
            <p className="s-sub mb-3">{t.noNews}</p>
            <Link to="/portal/marketplace/developers" className={buttonClass({ variant: 'glass' })}>{t.findDevelopers}</Link>
          </>
        ) : (
          <ul className="s-log">
            {overview.latestNotifications.slice(0, SHOWN).map((item) => (
              <li key={item.id}>
                <Link to={item.deepLink || '/notifications'} className="min-w-0 hover:underline">{locale === 'ar' ? item.titleAr : item.titleEn}</Link>
                <small>{formatAgo(item.createdAtUtc, locale)}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
      <figure className="s-shot m-0">
        <PropertyPhoto src={project?.coverImageUrl} alt={project?.name ?? ''} loading="eager" className="absolute inset-0 size-full" />
      </figure>
    </section>
  );
}

function CommissionBars() {
  const { locale } = useLocale();
  const t = brokerHomeCopy[locale];
  const records = useQuery(commissionsRecordsQuery({ pageSize: 100 })).data?.items ?? [];
  const months = lastMonths(6, locale).map(({ key, label }) => ({
    key,
    label,
    value: records.filter((record) => monthKey(record.createdAtUtc) === key).reduce((sum, record) => sum + record.totalCommissionAmount, 0),
  }));
  return (
    <div className="s-card s-deep">
      <h2 className="s-h2">{t.commissions}</h2>
      <p className="s-big mt-1">{formatMoney(months.reduce((sum, month) => sum + month.value, 0), locale, true)}</p>
      <p className="s-sub mb-4">{t.commissionsText}</p>
      <Bars label={t.commissions} items={months.map((month) => ({ ...month, text: month.value === 0 ? '0' : `${Math.round(month.value / 1000)}K` }))} />
      <Link to="/portal/commissions" className="s-link mt-3 inline-block">{t.allCommissions}</Link>
    </div>
  );
}

function ClientsJourney() {
  const { locale } = useLocale();
  const t = brokerHomeCopy[locale];
  const data = useQuery(crmPipelineQuery({})).data;
  if (!data) return <div className="s-card" aria-busy />;
  return (
    <div className="s-card flex flex-col">
      <h2 className="s-h2 mb-4">{t.journey}</h2>
      {data.totalLeads === 0 ? (
        <>
          <p className="s-sub mb-3">{t.noClients}</p>
          <Link to="/portal/marketplace" className={`${buttonClass()} self-start`}>{t.register}</Link>
        </>
      ) : (
        <>
          <Funnel
            items={[
              { label: t.steps.registered, value: data.totalLeads },
              { label: t.steps.accepted, value: data.acceptedLeads },
              { label: t.steps.deals, value: data.totalDeals },
              { label: t.steps.sold, value: data.soldDeals },
            ]}
          />
          <p className="s-note mt-auto">{t.rate(Math.round((data.soldDeals / data.totalLeads) * 10))}</p>
        </>
      )}
    </div>
  );
}

function TeamTable({ team }: { team: NonNullable<BrokerageOverview['teamSummary']> }) {
  const { locale } = useLocale();
  const t = brokerHomeCopy[locale];
  return (
    <div className="s-card">
      <div className="s-hd">
        <h2 className="s-h2">{t.team}</h2>
        <Link to="/portal/team" className="s-link">{t.wholeTeam}</Link>
      </div>
      <DataTable
        label={t.team}
        rows={team.members.slice(0, SHOWN)}
        rowKey={(member) => member.userId}
        columns={[
          { key: 'name', header: t.broker, cell: (member) => <Who name={member.fullName} /> },
          { key: 'follows', header: t.follows, cell: (member) => member.followedDevelopersCount },
          { key: 'actions', header: t.actions, cell: (member) => member.recentActivityCount },
        ]}
      />
    </div>
  );
}

function Activity({ items }: { items: BrokerageOverview['myRecentActivity'] }) {
  const { locale } = useLocale();
  const t = brokerHomeCopy[locale];
  return (
    <div className="s-card">
      <h2 className="s-h2 mb-3">{t.recent}</h2>
      {items.length === 0 ? (
        <p className="s-sub">{t.noRecent}</p>
      ) : (
        <ul className="s-log">
          {items.slice(0, 6).map((item) => (
            <li key={item.id}>
              <span className="min-w-0 wrap-anywhere"><bdi className="font-medium">{item.actorName}</bdi>: {activityText(item.summary, locale)}</span>
              <small>{formatAgo(item.occurredAtUtc, locale)}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

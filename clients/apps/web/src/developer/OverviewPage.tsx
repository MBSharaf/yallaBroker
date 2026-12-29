import { useQuery } from '@tanstack/react-query';
import { formatAgo, formatMoney, type Project, type RecentChange } from '@yallabroker/core';
import { buttonClass, cn, EmptyState, Meter, useLocale } from '@yallabroker/ui';
import { FolderKanban } from '@yallabroker/ui/icons';
import { Link } from 'react-router';
import { MyPlanCard } from '../billing/MyPlanCard';
import { developerReportQuery } from '../knowledge/queries';
import { UpgradeCard } from '../portal/PlanGate';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { homeCopy } from './home/copy';
import { HomeHero } from './home/HomeHero';
import { AssistantCard, CommissionsCard, CompaniesCard, JourneyCard, SalesCard, TeamCard } from './home/HomeReports';
import { UnitStatusPill } from './pills';
import { offersQuery, overviewQuery, projectsQuery } from './queries';
import { useNow } from '../session/useNow';

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const REPORT_DAYS = 30;
const SHOWN_PROJECTS = 3;

export function OverviewPage() {
  const { locale } = useLocale();
  const t = homeCopy[locale];
  const { can, locked } = usePermissions();
  const overview = useQuery(overviewQuery);
  const projects = useQuery(projectsQuery);
  const offers = useQuery({ ...offersQuery, enabled: can('units.view') });
  const now = useNow();
  const range = { fromUtc: new Date(now - REPORT_DAYS * DAY).toISOString() };
  const report = useQuery({ ...developerReportQuery(range), enabled: can('reports.view') && !locked('reports') }).data;
  const ending = (offers.data ?? []).filter((offer) => {
    const left = offer.endsAtUtc ? Date.parse(offer.endsAtUtc) - now : Infinity;
    return offer.isActive && left > 0 && left <= WEEK;
  }).length;

  return (
    <QueryView query={projects} shape="page">
      {(items) => (
        <>
          {items.length > 0 ? (
            <HomeHero projects={items} />
          ) : (
            <EmptyState title={t.noProjects} text={t.noProjectsText} icon={<FolderKanban className="size-7" />}>
              {can('projects.create') && <Link to="/portal/projects?new=1" className={buttonClass()}>{t.addProject}</Link>}
            </EmptyState>
          )}
          <section className="s-row s-g3" aria-label={t.needLabel}>
            {can('leads.view') && <Need count={overview.data?.pendingLeads ?? 0} title={t.leads} text={t.leadsText} action={t.leadsAction} to="/portal/crm/leads" warm />}
            {can('chat.view') && <Need count={overview.data?.waitingForHumanConversations ?? 0} title={t.chats} text={t.chatsText} action={t.chatsAction} to="/portal/chat" />}
            {can('units.view') && <Need count={ending} title={t.offers} text={t.offersText} action={t.offersAction} to="/portal/offers" />}
          </section>
          <MyPlanCard />
          {items.length > 0 && (
            <section>
              <div className="s-hd px-1.5">
                <h2 className="s-h2">{t.projects}</h2>
                <Link to="/portal/projects" className="s-link">{t.allProjects}</Link>
              </div>
              <div className="s-row s-g3">
                {items.slice(0, SHOWN_PROJECTS).map((project) => <ProjectPhotoCard key={project.id} project={project} />)}
              </div>
            </section>
          )}
          <section className="s-row s-g3 t2">
            {can('deals.view') && <SalesCard />}
            {report && <JourneyCard report={report} />}
            {report && <AssistantCard report={report} />}
          </section>
          {can('reports.view') && locked('reports') && <UpgradeCard feature="reports" />}
          <section className="s-row s-g53">
            {report && <CompaniesCard report={report} />}
            {can('commissions.view') && !locked('commissions') && <CommissionsCard />}
          </section>
          <section className="s-row s-g53">
            <ChangesCard changes={overview.data?.recentChanges ?? []} />
            {report && <TeamCard report={report} />}
          </section>
        </>
      )}
    </QueryView>
  );
}

interface NeedProps {
  count: number;
  title: string;
  text: string;
  action: string;
  to: string;
  warm?: boolean;
}

export function Need({ count, title, text, action, to, warm = false }: NeedProps) {
  return (
    <div className="s-card s-need">
      <span className={cn('s-need-n', warm && 'w')}>{count}</span>
      <div>
        <h2 className="s-h3">{title}</h2>
        <p className="s-sub">{text}</p>
      </div>
      <Link to={to} className={buttonClass({ variant: warm && count > 0 ? 'warm' : 'glass', size: 'sm' })}>{action}</Link>
    </div>
  );
}

function ProjectPhotoCard({ project }: { project: Project }) {
  const { locale } = useLocale();
  const t = homeCopy[locale];
  const taken = project.unitCount - project.availableCount;
  return (
    <Link to={`/portal/projects/${project.id}`} className="s-photo">
      <PropertyPhoto src={project.coverImageUrl} alt="" className="absolute inset-0 size-full" />
      <span className="s-tag a">{t.available(project.availableCount)}</span>
      <span className="s-plate">
        <strong><bdi>{project.name}</bdi></strong>
        <span>{project.district}{locale === 'ar' ? '، ' : ', '}{project.city}</span>
        <Meter percent={project.unitCount > 0 ? (taken / project.unitCount) * 100 : 0} />
        <span className="s-plate-row">
          <span>{taken} / {project.unitCount}</span>
          {project.fromPrice !== null && <b className="font-semibold">{t.startsAt} {formatMoney(project.fromPrice, locale, true)}</b>}
        </span>
      </span>
    </Link>
  );
}

function ChangesCard({ changes }: { changes: RecentChange[] }) {
  const { locale } = useLocale();
  const t = homeCopy[locale];
  return (
    <div className="s-card">
      <div className="s-hd"><h2 className="s-h2">{t.changes}</h2></div>
      {changes.length === 0 ? (
        <p className="s-sub">{t.noChanges}</p>
      ) : (
        <ul className="s-log">
          {changes.map((change) => (
            <li key={`${change.projectName}-${change.unitCode}-${change.changedAtUtc}-${change.newStatus}`}>
              <span>
                <bdi dir="ltr" className="font-medium">{change.unitCode}</bdi>{' '}
                <span className="text-ink-soft"><bdi>{change.projectName}</bdi></span>{' '}
                {change.newStatus !== null ? (
                  <UnitStatusPill status={change.newStatus} />
                ) : (
                  <b className="font-semibold tabular-nums">{formatMoney(change.newPrice ?? 0, locale)}</b>
                )}
              </span>
              <small>{formatAgo(change.changedAtUtc, locale)}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

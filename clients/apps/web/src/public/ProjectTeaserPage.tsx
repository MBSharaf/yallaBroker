import { useQuery } from '@tanstack/react-query';
import { ApiError, catalog, CompanyStatus, CompanyType } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { Lock } from '@yallabroker/ui/icons';
import { Navigate, useParams } from 'react-router';
import { QueryView } from '../session/QueryView';
import { currentUserQuery } from '../session/session';
import { PAGES } from './pages';
import { ButtonLink, Checks } from './parts';
import { projectCopy } from './projectCopy';
import { PageHead, SiteFrame } from './SiteFrame';
import { Stage } from './Stage';

/** Where the WhatsApp link leads: a signed-in brokerage goes on to the marketplace, everyone else sees the safe summary. */
export function ProjectTeaserPage() {
  const { projectId = '' } = useParams();
  const { locale } = useLocale();
  const t = projectCopy[locale];
  const { projectTypes, projects } = catalogCopy[locale];
  const session = useQuery({ ...currentUserQuery, retry: false });
  const project = useQuery({ queryKey: ['public-project', projectId], queryFn: () => catalog.publicProject(projectId), retry: false });

  if (session.data?.companyType === CompanyType.Brokerage && session.data.companyStatus === CompanyStatus.Approved) {
    return <Navigate to={`/portal/marketplace/projects/${projectId}`} replace />;
  }

  if (project.error instanceof ApiError && project.error.status === 404) {
    return (
      <SiteFrame title={t.missingTitle}>
        <PageHead title={t.missingTitle} tone="lavender" lead={t.missing} view="close">
          <div className="pub-actions">
            <ButtonLink to="/apply?role=brokerage">{t.register}</ButtonLink>
          </div>
        </PageHead>
      </SiteFrame>
    );
  }

  return (
    <SiteFrame title={project.data?.name ?? projects}>
      <div className={project.data ? undefined : 'pub-wrap py-16'}>
        <QueryView query={project}>
          {({ type, name, developerName, district, city, fromPrice }) => (
            <ProjectSummary
              type={projectTypes[type] ?? projects}
              name={name}
              developerName={developerName}
              place={[district, city].join(locale === 'ar' ? '، ' : ', ')}
              fromPrice={fromPrice}
            />
          )}
        </QueryView>
      </div>
    </SiteFrame>
  );
}

/** The same page with an invented project, for visitors who have no project link yet. */
export function ExampleProjectPage() {
  const { locale } = useLocale();
  const t = projectCopy[locale];
  return (
    <SiteFrame title={t.example}>
      <ProjectSummary
        isExample
        type={t.exampleType}
        name="Palm Crest East"
        developerName="Palm Crest Developments"
        place={t.examplePlace}
        fromPrice={3_700_000}
      />
    </SiteFrame>
  );
}

interface ProjectSummaryProps {
  type: string;
  name: string;
  developerName: string;
  place: string;
  fromPrice: number | null;
  isExample?: boolean;
}

function ProjectSummary({ type, name, developerName, place, fromPrice, isExample = false }: ProjectSummaryProps) {
  const { locale } = useLocale();
  const t = projectCopy[locale];
  return (
    <section className="pub-wrap pub-head items-start">
      <div>
        <span className="pub-tag is-mint">{type}</span> {isExample && <span className="pub-tag is-plain">{t.example}</span>}
        <h1 className="mt-3 wrap-anywhere">
          <bdi>{name}</bdi>
        </h1>
        <p className="pub-lead">
          <bdi>{developerName}</bdi>
          <br />
          {place}
        </p>
        {fromPrice !== null && (
          <div className="pub-box is-deep mt-6 text-start">
            <p>{t.from}</p>
            <p className="pub-num text-[44px] leading-tight font-bold text-ink">
              {locale === 'en' && <small className="text-[17px]">EGP </small>}
              {new Intl.NumberFormat('en-US').format(fromPrice)}
              {locale === 'ar' && <small className="text-[17px]"> جنيه</small>}
            </p>
          </div>
        )}
        <div className="pub-box mt-4 grid gap-3.5 text-start">
          <h2 className="flex items-center gap-2.5 text-[22px]">
            <Lock aria-hidden className="pub-icon" />
            {t.locked}
          </h2>
          <Checks items={t.points} />
          <ButtonLink to="/apply?role=brokerage">{t.register}</ButtonLink>
          <ButtonLink to={PAGES.signIn.path} look="plain">
            {t.signIn}
          </ButtonLink>
        </div>
      </div>
      <Stage view="close" />
    </section>
  );
}

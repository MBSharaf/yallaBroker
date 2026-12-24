import { useQuery } from '@tanstack/react-query';
import { ApiError, catalog, CompanyStatus, CompanyType, type PublicUnitCard } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { Link, Navigate, useParams } from 'react-router';
import { marketCopy } from '../marketplace/copy';
import { QueryView } from '../session/QueryView';
import { currentUserQuery } from '../session/session';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { MissingPage, PriceBox } from './listingParts';
import { projectCopy } from './projectCopy';
import { PublicPhotos } from './PublicPhotos';
import { RegisterBox } from './RegisterBox';
import { SiteFrame } from './SiteFrame';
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

  if (project.error instanceof ApiError && project.error.status === 404) return <MissingPage title={t.missingTitle} />;

  return (
    <SiteFrame title={project.data?.name ?? projects}>
      <div className={project.data ? undefined : 'pub-wrap py-16'}>
        <QueryView query={project}>
          {({ type, name, developerName, district, city, fromPrice, description, facilities, photos, units, ...terms }) => (
            <>
              <ProjectSummary
                type={projectTypes[type] ?? projects}
                name={name}
                developerName={developerName}
                place={[district, city].join(locale === 'ar' ? '، ' : ', ')}
                fromPrice={fromPrice}
                details={[description, facilities, marketCopy[locale].terms(terms.downPaymentPercent ?? null, terms.installmentYears ?? null)].filter((text) => !!text)}
                photos={photos ?? []}
                next={`/portal/marketplace/projects/${projectId}`}
              />
              {units && units.length > 0 && <OpenUnits units={units} />}
            </>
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
  details?: (string | null | undefined)[];
  photos?: string[];
  /** Where somebody with an account goes after signing in. */
  next?: string;
  isExample?: boolean;
}

function ProjectSummary({ type, name, developerName, place, fromPrice, details = [], photos = [], next, isExample = false }: ProjectSummaryProps) {
  const { locale } = useLocale();
  const t = projectCopy[locale];
  return (
    <section className="pub-wrap pub-head items-start">
      <div className="pub-listing">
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
        </div>
        {fromPrice !== null && <PriceBox label={t.from} amount={fromPrice} />}
        {details.map((text) => <p key={text} className="wrap-anywhere">{text}</p>)}
        <RegisterBox next={next} />
      </div>
      {photos.length > 0 ? <PublicPhotos photos={photos} alt={name} /> : <Stage view="close" />}
    </section>
  );
}

function OpenUnits({ units }: { units: PublicUnitCard[] }) {
  const { locale } = useLocale();
  const t = projectCopy[locale];
  const { unitTypes, sqm } = catalogCopy[locale];
  const comma = locale === 'ar' ? '، ' : ', ';
  return (
    <section className="pub-wrap pub-section">
      <h2>{t.units}</h2>
      <ul className="pub-units">
        {units.map((unit) => (
          <li key={unit.id}>
            <Link to={`/u/${unit.id}`}>
              <PropertyPhoto src={unit.coverUrl} alt="" className="pub-photo" />
              <b>{t.money(unit.price)}</b>
              <span>
                {[unitTypes[unit.type], `${unit.areaSqm} ${sqm}`, unit.bedrooms !== null && `${t.facts.rooms}: ${unit.bedrooms}`, unit.floor && `${t.facts.floor}: ${unit.floor}`].filter(Boolean).join(comma)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

import { useQuery } from '@tanstack/react-query';
import { ApiError, catalog, CompanyStatus, CompanyType, formatDay, type PublicUnit } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { Navigate, useParams } from 'react-router';
import { QueryView } from '../session/QueryView';
import { currentUserQuery } from '../session/session';
import { MissingPage, PriceBox } from './listingParts';
import { TextLink } from './parts';
import { projectCopy } from './projectCopy';
import { PublicPhotos } from './PublicPhotos';
import { RegisterBox } from './RegisterBox';
import { SiteFrame } from './SiteFrame';
import { Stage } from './Stage';

/** Where the WhatsApp link of one unit leads: an approved brokerage goes on to the market, everyone else sees the unit. */
export function UnitTeaserPage() {
  const { unitId = '' } = useParams();
  const { locale } = useLocale();
  const session = useQuery({ ...currentUserQuery, retry: false });
  const unit = useQuery({ queryKey: ['public-unit', unitId], queryFn: () => catalog.publicUnit(unitId), retry: false });
  if (session.data?.companyType === CompanyType.Brokerage && session.data.companyStatus === CompanyStatus.Approved) {
    return <Navigate to={`/portal/marketplace/units/${unitId}`} replace />;
  }
  if (unit.error instanceof ApiError && unit.error.status === 404) return <MissingPage title={projectCopy[locale].missingUnit} />;
  return (
    <SiteFrame title={unit.data?.projectName ?? catalogCopy[locale].unit}>
      <div className={unit.data ? undefined : 'pub-wrap py-16'}>
        <QueryView query={unit}>{(data) => <UnitSummary unit={data} />}</QueryView>
      </div>
    </SiteFrame>
  );
}

function UnitSummary({ unit }: { unit: PublicUnit }) {
  const { locale } = useLocale();
  const t = projectCopy[locale];
  const { unitTypes, unitStatus, sqm } = catalogCopy[locale];
  const comma = locale === 'ar' ? '، ' : ', ';
  const facts = [
    [t.facts.area, `${unit.areaSqm} ${sqm}`],
    [t.facts.rooms, unit.bedrooms],
    [t.facts.bathrooms, unit.bathrooms],
    [t.facts.floor, unit.floor],
    [t.facts.view, unit.view],
    [t.facts.finishing, unit.finishing],
    [t.facts.down, unit.downPayment === null ? null : t.money(unit.downPayment)],
    [t.facts.years, unit.installmentYears === null ? null : t.years(unit.installmentYears)],
    [t.facts.delivery, unit.deliveryDate && formatDay(unit.deliveryDate, locale)],
  ].filter(([, value]) => value !== null && value !== '');
  return (
    <section className="pub-wrap pub-head items-start">
      <div className="pub-listing">
        <div>
          <span className="pub-tag is-mint">{unitTypes[unit.type]}</span> <span className="pub-tag">{unitStatus[unit.status]}</span>
          <h1 className="mt-3 wrap-anywhere"><bdi>{unit.projectName}</bdi></h1>
          <p className="pub-lead"><bdi>{unit.developerName}</bdi><br />{unit.district}{comma}{unit.city}</p>
        </div>
        <PriceBox label={t.price} amount={unit.price} />
        <dl className="pub-specs">
          {facts.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        {unit.description && <p className="wrap-anywhere">{unit.description}</p>}
        <p><TextLink to={`/p/${unit.projectId}`}>{t.moreUnits}</TextLink></p>
      </div>
      <div className="pub-listing">
        {unit.photos.length > 0 ? <PublicPhotos photos={unit.photos} alt={unit.projectName} /> : <Stage view="close" />}
        <RegisterBox next={`/portal/marketplace/units/${unit.id}`} />
      </div>
    </section>
  );
}

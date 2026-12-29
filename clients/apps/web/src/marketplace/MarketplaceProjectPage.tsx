import { useQuery } from '@tanstack/react-query';
import { formatDay, formatMoney, resolveUrl, SavedTargetKind, UnitStatus, VisibilityMode, type MarketplaceProjectDetail } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { BigFigure, buttonClass, cn, GlassButton, Lines, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { FileText } from '@yallabroker/ui/icons';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { RegisterCilModal } from '../crm/RegisterCilModal';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { Building } from '../spatial/Building';
import { toBuildings } from '../spatial/buildingLevels';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { Scene } from '../spatial/Scene';
import { countByStatus, StatusBoxes } from '../spatial/unitStatus';
import { marketCopy } from './copy';
import { VisibilityBadges } from './MarketplaceBadges';
import { AskButton, HeartButton, useSavedIds } from './MarketCards';
import { projectShareUrl } from './shareLinks';
import { projectDetailQuery } from './queries';
import { UpdatedNote } from './UpdatedNote';

export function MarketplaceProjectPage() {
  const { projectId = '' } = useParams();
  const { locale } = useLocale();
  const detail = useQuery(projectDetailQuery(projectId));
  return (
    <div className="s-row">
      <Link to="/portal/marketplace/projects" className="s-pill s-sm justify-self-start">{marketCopy[locale].back}</Link>
      <QueryView query={detail} shape="page">{(project) => <ProjectView key={project.summary.id} project={project} />}</QueryView>
    </div>
  );
}

function ProjectView({ project }: { project: MarketplaceProjectDetail }) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const mkt = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const { can } = usePermissions();
  const savedIds = useSavedIds();
  const [registering, setRegistering] = useState(false);
  const { summary, assets, offers, summaryOnlyModels } = project;
  const comma = locale === 'ar' ? '، ' : ', ';
  const photos = assets.filter((asset) => asset.contentType.startsWith('image/'));
  const files = assets.filter((asset) => !asset.contentType.startsWith('image/'));

  return (
    <>
      <section className="s-hero s-cine slim">
        <Scene src={summary.coverImageUrl && resolveUrl(summary.coverImageUrl)} />
        <div className="s-hero-text">
          <div className="s-hero-top">
            <div className="s-chips">
              <StatusPill>{cat.projectTypes[summary.type]}</StatusPill>
              <VisibilityBadges {...summary} />
            </div>
            <div>
              <h2 className="s-title"><bdi>{summary.name}</bdi></h2>
              <p className="s-sub mt-1">
                {summary.district}{comma}{summary.city}{'. '}
                <Link to={`/portal/marketplace/developers/${summary.developerId}`} className="s-link"><bdi>{summary.developerName}</bdi></Link>
              </p>
            </div>
            {summary.fromPrice !== null && <BigFigure label={t.from} value={formatMoney(summary.fromPrice, locale, true)} />}
          </div>
          <div className="s-hero-glass">
            {project.description && <p className="text-sm">{project.description}</p>}
            <div className="s-chips mt-auto pt-1">
              {can('pipeline.leads.create') && <GlassButton onClick={() => setRegistering(true)}>{t.register}</GlassButton>}
              <AskButton about={{ developerTenantId: summary.developerId, projectId: summary.id }} />
              {can('marketplace.share_card') && (summary.visibilityMode === VisibilityMode.Public || summary.isSummaryOnly) && (
                <a href={projectShareUrl(project, locale)} target="_blank" rel="noreferrer" className={buttonClass({ variant: 'glass' })}>{t.send}</a>
              )}
            </div>
          </div>
        </div>
        <div className="s-card self-start">
          <Lines
            ruled
            items={[
              { label: t.available, value: summary.availableUnitsCount === null ? t.noNumber : t.found(summary.availableUnitsCount) },
              ...(summary.fromPrice === null ? [{ label: t.from, value: cat.noPrice }] : []),
              { label: t.payment, value: t.terms(summary.downPaymentPercent, summary.installmentYears) },
              { label: t.delivery, value: summary.deliveryDate ? formatDay(summary.deliveryDate, locale) : t.noDate },
            ]}
          />
          <UpdatedNote at={summary.updatedAtUtc} />
          {project.facilities && <p className="s-sub mt-3">{cat.facilities}: {project.facilities}</p>}
        </div>
        <figure className="s-shot m-0">
          <PropertyPhoto src={summary.coverImageUrl} alt={summary.name} loading="eager" className="absolute inset-0 size-full" />
          <HeartButton targetKind={SavedTargetKind.Project} targetId={summary.id} name={summary.name} isSaved={savedIds.has(summary.id)} />
        </figure>
      </section>

      {offers.map((offer) => (
        <Notice key={offer.id} tone="gold">
          {offer.unitCode && <><bdi>{offer.unitCode}</bdi>: </>}{offer.title}
          {offer.discountPercent !== null && `${comma}${offer.discountPercent}%`}
          {offer.endsAtUtc && `${comma}${t.ends(formatDay(offer.endsAtUtc, locale))}`}
        </Notice>
      ))}

      {summary.isSummaryOnly ? (
        <section className="s-card">
          <h2 className="s-h2">{mkt.sections.summaryModels}</h2>
          <p className="s-sub mb-3">{mkt.sections.summaryNote}</p>
          <Lines
            ruled
            items={summaryOnlyModels.map((model) => ({
              label: [
                cat.unitTypes[model.unitType],
                model.bedrooms === null ? null : mkt.rooms(model.bedrooms),
                model.maxAreaSqm > model.minAreaSqm ? `${model.minAreaSqm} - ${mkt.areaSqm(model.maxAreaSqm)}` : mkt.areaSqm(model.minAreaSqm),
              ].filter(Boolean).join(comma),
              value: `${mkt.fromPrice} ${formatMoney(model.fromPrice, locale, true)}`,
            }))}
          />
        </section>
      ) : (
        <Units project={project} />
      )}

      {(photos.length > 0 || files.length > 0) && (
        <section className="s-card">
          <h2 className="s-h2 mb-3">{photos.length > 0 ? t.photos : t.files}</h2>
          <div className="s-row s-g4">
            {photos.map((asset, index) => (
              <a key={asset.id} href={asset.url} target="_blank" rel="noreferrer" className="s-photo sh mb-0!" aria-label={t.photo(index + 1)}>
                <PropertyPhoto src={asset.url} alt="" className="size-full" />
              </a>
            ))}
          </div>
          <div className="s-chips mt-3">
            {files.map((asset) => (
              <a key={asset.id} href={asset.url} target="_blank" rel="noreferrer" className="s-pill">
                <FileText aria-hidden className="size-4" />
                <bdi>{asset.fileName}</bdi>
              </a>
            ))}
          </div>
        </section>
      )}
      {registering && (
        <RegisterCilModal open onClose={() => setRegistering(false)} defaultDeveloperId={summary.developerId} defaultProjectId={summary.id} />
      )}
    </>
  );
}

/** The building drawn from the units this company may see, with the available ones listed beside it. */
function Units({ project: { units, summary } }: { project: MarketplaceProjectDetail }) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const mkt = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const navigate = useNavigate();
  const buildings = useMemo(() => toBuildings(units), [units]);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<number>();
  const [hovered, setHovered] = useState<string>();
  const levels = buildings[index];
  const available = units.filter((unit) => unit.status === UnitStatus.Available);
  if (!levels) return <section className="s-card"><p className="s-sub py-8 text-center">{mkt.empty.units}</p></section>;

  return (
    <div className="s-row s-proj">
      <section className="s-card s-stage">
        <div className="s-hd">
          <p className="s-sub">{t.buildingHint}</p>
          {buildings.length > 1 && (
            <div className="s-chips">
              {buildings.map((_, number) => (
                <button key={number} type="button" className="s-pill s-sm" aria-pressed={number === index} onClick={() => setIndex(number)}>{number + 1}</button>
              ))}
            </div>
          )}
        </div>
        <Building
          levels={levels}
          projectType={summary.type}
          highlight={status}
          selectedId={hovered}
          label={t.buildingOf(summary.name)}
          unitLabel={(unit) => `${unit.code}, ${cat.unitStatus[unit.status]}`}
          onPick={(unit) => void navigate(`/portal/marketplace/units/${unit.id}`)}
        />
        <StatusBoxes counts={countByStatus(units)} picked={status} onPick={setStatus} />
      </section>
      <section className="s-card flex max-h-[44rem] flex-col">
        <div className="s-hd">
          <h2 className="s-h2">{t.availableNow}</h2>
          <StatusPill tone="success">{t.found(available.length)}</StatusPill>
        </div>
        {available.length === 0 ? (
          <p className="s-sub py-8 text-center">{t.noneAvailable}</p>
        ) : (
          <ul className={cn('s-list overflow-y-auto')}>
            {available.map((unit) => (
              <li key={unit.id} className="s-list" onPointerEnter={() => setHovered(unit.id)} onPointerLeave={() => setHovered(undefined)}>
                <Link to={`/portal/marketplace/units/${unit.id}`}>
                  <span className="s-thumb"><PropertyPhoto src={unit.coverImageUrl ?? summary.coverImageUrl} alt="" className="size-full" /></span>
                  <span className="min-w-0 flex-1 font-medium">
                    <bdi dir="ltr">{unit.code}</bdi>, {cat.unitTypes[unit.unitType]}
                    <small>{mkt.areaSqm(unit.areaSqm)}{unit.floor !== null && `, ${t.floor(unit.floor)}`}</small>
                  </span>
                  <b className="font-semibold tabular-nums">{formatMoney(unit.price, locale, true)}</b>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { CatalogAssetOwnerKind, formatDay, formatMoney, resolveUrl, UnitStatus, type Project } from '@yallabroker/core';
import { BigFigure, buttonClass, cn, useLocale } from '@yallabroker/ui';
import { FileSpreadsheet } from '@yallabroker/ui/icons';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { usePermissions } from '../../portal/permissions';
import { Building } from '../../spatial/Building';
import { toBuildings } from '../../spatial/buildingLevels';
import { PropertyPhoto } from '../../spatial/PropertyPhoto';
import { Scene } from '../../spatial/Scene';
import { countByStatus, StatusBar, StatusBoxes } from '../../spatial/unitStatus';
import { allUnitsQuery, assetsQuery } from '../queries';
import { homeCopy } from './copy';

const MAX_CHOICES = 6;
const MAX_THUMBS = 3;

/** The chosen project: its figures, its building drawn from the real units, and its photos. */
export function HomeHero({ projects }: { projects: Project[] }) {
  const { locale } = useLocale();
  const t = homeCopy[locale];
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [chosenId, setChosenId] = useState<string>();
  const [status, setStatus] = useState<number>();
  const [photoId, setPhotoId] = useState<string>();
  const project = projects.find((item) => item.id === chosenId) ?? projects[0];
  const units = useQuery({ ...allUnitsQuery(project?.id ?? ''), enabled: project !== undefined && can('units.view') });
  const assets = useQuery({ ...assetsQuery(CatalogAssetOwnerKind.Project, project?.id ?? ''), enabled: project !== undefined });
  const levels = useMemo(() => toBuildings(units.data ?? [])[0], [units.data]);

  if (!project) return null;
  const counts = countByStatus(units.data ?? []);
  const photos = (assets.data ?? []).filter((asset) => asset.contentType.startsWith('image/'));
  const photo = photos.find((asset) => asset.id === photoId) ?? photos[0];
  const choose = (id: string) => {
    setChosenId(id);
    setStatus(undefined);
    setPhotoId(undefined);
  };

  return (
    <section className={cn('s-hero s-cine', !levels && 'slim')}>
      <Scene src={photo ? resolveUrl(photo.signedUrl) : project.coverImageUrl && resolveUrl(project.coverImageUrl)} />
      <div className="s-hero-text">
        <div className="s-hero-top">
          {projects.length > 1 && (
            <div className="s-chips">
              {projects.slice(0, MAX_CHOICES).map((item) => (
                <button key={item.id} type="button" className="s-pill s-sm" aria-pressed={item.id === project.id} onClick={() => choose(item.id)}>
                  <bdi>{item.name}</bdi>
                </button>
              ))}
            </div>
          )}
          <div>
            <h2 className="s-title"><bdi>{project.name}</bdi></h2>
            <p className="s-sub mt-1">
              {project.district}{locale === 'ar' ? '، ' : ', '}{project.city}
              {project.deliveryDate && `. ${t.delivery(formatDay(project.deliveryDate, locale))}`}
            </p>
          </div>
          <BigFigure label={t.availableNow} value={counts[UnitStatus.Available] ?? project.availableCount} />
        </div>
        <div className="s-hero-glass">
          <p className="font-medium">
            {t.sold(counts[UnitStatus.Sold] ?? 0, project.unitCount)}
            {locale === 'ar' ? '، ' : ', '}
            {project.fromPrice === null ? t.noAvailable : t.from(formatMoney(project.fromPrice, locale, true))}
          </p>
          <StatusBar counts={counts} />
          <StatusBoxes counts={counts} picked={status} onPick={setStatus} />
          <div className="s-chips mt-auto pt-1">
            <Link to={`/portal/projects/${project.id}`} className={buttonClass()}>{t.openProject}</Link>
            {can('units.import_ai') && (
              <Link to={`/portal/projects/${project.id}/import`} className={buttonClass({ variant: 'glass' })}>
                <FileSpreadsheet aria-hidden className="size-4.5" />
                {t.excel}
              </Link>
            )}
          </div>
        </div>
      </div>
      {levels && (
        <div className="s-hero-building">
          <Building
            levels={levels}
            projectType={project.type}
            highlight={status}
            label={t.buildingOf(project.name)}
            onPick={(unit) => void navigate(`/portal/projects/${project.id}?unit=${unit.id}`)}
          />
        </div>
      )}
      <figure className="s-shot m-0">
        {photo ? (
          <img src={resolveUrl(photo.signedUrl)} alt={project.name} referrerPolicy="no-referrer" />
        ) : (
          <PropertyPhoto src={project.coverImageUrl} alt={project.name} loading="eager" className="absolute inset-0 size-full" />
        )}
        {photos.length > 1 && (
          <figcaption>
            {photos.filter((asset) => asset.id !== photo?.id).slice(0, MAX_THUMBS).map((asset) => (
              <button key={asset.id} type="button" className="cursor-pointer" aria-label={asset.fileName} onClick={() => setPhotoId(asset.id)}>
                <img src={resolveUrl(asset.signedUrl)} alt="" referrerPolicy="no-referrer" />
              </button>
            ))}
          </figcaption>
        )}
      </figure>
    </section>
  );
}

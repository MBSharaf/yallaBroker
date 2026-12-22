import { useQuery } from '@tanstack/react-query';
import { CatalogAssetOwnerKind, formatMoney, resolveUrl, type Project, type Unit } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { FolderKanban } from '@yallabroker/ui/icons';
import { useMemo, useState } from 'react';
import { Building } from '../spatial/Building';
import { toBuildings } from '../spatial/buildingLevels';
import { countByStatus, StatusBoxes } from '../spatial/unitStatus';
import { projectStageCopy } from './projectStageCopy';
import { assetsQuery } from './queries';

const MAX_PHOTOS = 4;

interface ProjectStageProps {
  project: Project;
  units: Unit[];
  selectedId?: string;
  onPick: (unitId: string) => void;
}

/** The building drawn from the project's units, with its photos behind the same frame. */
export function ProjectStage({ project, units, selectedId, onPick }: ProjectStageProps) {
  const { locale } = useLocale();
  const t = projectStageCopy[locale];
  const c = catalogCopy[locale];
  const [status, setStatus] = useState<number>();
  const [view, setView] = useState<string>();
  const [part, setPart] = useState(0);
  const buildings = useMemo(() => toBuildings(units), [units]);
  const photos = (useQuery(assetsQuery(CatalogAssetOwnerKind.Project, project.id)).data ?? [])
    .filter((asset) => asset.contentType.startsWith('image/'))
    .slice(0, MAX_PHOTOS);
  const photo = photos.find((asset) => asset.id === view);
  const levels = buildings[part] ?? buildings[0];
  const byId = useMemo(() => new Map(units.map((unit) => [unit.id, unit])), [units]);

  return (
    <section className="s-card s-stage" aria-label={t.stageLabel}>
      <div className="s-hd mb-1">
        <h2 className="s-h2"><bdi>{project.name}</bdi></h2>
        {buildings.length > 1 && !photo && (
          <div className="s-chips">
            {buildings.map((_, index) => (
              <button key={index} type="button" className="s-pill s-sm" aria-pressed={index === part} onClick={() => setPart(index)}>
                {t.buildingNumber(index + 1)}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="s-sub">{levels ? t.hint : t.noUnits}</p>
      {photo ? (
        <img src={resolveUrl(photo.signedUrl)} alt={project.name} referrerPolicy="no-referrer" className="mt-2 h-108 w-full flex-1 rounded-panel object-cover" />
      ) : levels ? (
        <Building
          levels={levels}
          projectType={project.type}
          selectedId={selectedId}
          highlight={status}
          label={`${t.building}: ${project.name}`}
          unitLabel={(unit) => `${unit.code}, ${c.unitStatus[unit.status]}, ${formatMoney(byId.get(unit.id)?.price ?? 0, locale)}`}
          onPick={(unit) => onPick(unit.id)}
        />
      ) : (
        <div className="grid flex-1 place-items-center text-ink-soft"><FolderKanban aria-hidden className="size-14" /></div>
      )}
      {photos.length > 0 && (
        <div className="s-gal">
          <button type="button" aria-pressed={!photo} onClick={() => setView(undefined)}>
            <FolderKanban aria-hidden className="size-5" />
            {t.building}
          </button>
          {photos.map((asset) => (
            <button key={asset.id} type="button" aria-pressed={asset.id === view} aria-label={asset.fileName} onClick={() => setView(asset.id)}>
              <img src={resolveUrl(asset.signedUrl)} alt="" referrerPolicy="no-referrer" />
            </button>
          ))}
        </div>
      )}
      <StatusBoxes counts={countByStatus(units)} picked={status} onPick={setStatus} />
    </section>
  );
}

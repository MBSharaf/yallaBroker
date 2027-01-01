import { useQuery } from '@tanstack/react-query';
import { CatalogAssetOwnerKind, CatalogAssetRole, type Project } from '@yallabroker/core';
import { Notice, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { QueryView } from '../session/QueryView';
import { developerCopy } from './copy';
import { MediaSection } from './MediaSection';
import { ProjectDrawingsCard } from './ProjectDrawingsCard';
import { ProjectHeader } from './ProjectHeader';
import { ProjectStage } from './ProjectStage';
import { projectStageCopy } from './projectStageCopy';
import { ProjectUnitsSection } from './ProjectUnitsSection';
import { allUnitsQuery, projectQuery, projectsQuery } from './queries';
import { UnitDialog } from './UnitDialog';
import { NoUnitPanel, UnitPanel } from './UnitPanel';

const PROJECT_ASSETS = [CatalogAssetRole.Cover, CatalogAssetRole.GalleryImage, CatalogAssetRole.BrochurePdf, CatalogAssetRole.Document];

export function ProjectPage() {
  const { projectId = '' } = useParams();
  const project = useQuery(projectQuery(projectId));
  const others = useQuery(projectsQuery).data ?? [];
  return (
    <>
      {others.length > 1 && (
        <div className="s-chips">
          {others.map((item) => (
            <Link key={item.id} to={`/portal/projects/${item.id}`} className={item.id === projectId ? 's-pill s-sm s-main-pill' : 's-pill s-sm'} aria-current={item.id === projectId ? 'true' : undefined}>
              <bdi>{item.name}</bdi>
            </Link>
          ))}
        </div>
      )}
      <QueryView query={project} shape="page">{(data) => <ProjectView key={data.id} project={data} />}</QueryView>
    </>
  );
}

function ProjectView({ project }: { project: Project }) {
  const { locale } = useLocale();
  const units = useQuery(allUnitsQuery(project.id));
  const [params, setParams] = useSearchParams();
  const [managing, setManaging] = useState(false);
  const selected = units.data?.find((unit) => unit.id === params.get('unit'));
  const pick = (unitId: string) => setParams({ unit: unitId }, { replace: true, preventScrollReset: true });

  return (
    <>
      <ProjectHeader project={project} />
      {project.hiddenReason && <Notice tone="danger">{developerCopy[locale].hiddenByPlatform(project.hiddenReason)}</Notice>}
      <QueryView query={units} shape="page">
        {(items) => (
          <div className="s-row s-proj" aria-label={projectStageCopy[locale].stageLabel}>
            <ProjectStage project={project} units={items} selectedId={selected?.id} onPick={pick} />
            {selected ? (
              <UnitPanel key={`${selected.id}-${selected.rowVersion}-${selected.visibilityMode}`} unit={selected} onOpenAll={() => setManaging(true)} />
            ) : (
              <NoUnitPanel />
            )}
          </div>
        )}
      </QueryView>
      <ProjectUnitsSection project={project} onPick={pick} />
      <ProjectDrawingsCard projectId={project.id} />
      <MediaSection ownerKind={CatalogAssetOwnerKind.Project} ownerId={project.id} roles={PROJECT_ASSETS} />
      {managing && selected && <UnitDialog unit={selected} onClose={() => setManaging(false)} />}
    </>
  );
}

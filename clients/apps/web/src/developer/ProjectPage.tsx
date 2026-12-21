import { useQuery } from '@tanstack/react-query';
import { CatalogAssetOwnerKind, CatalogAssetRole } from '@yallabroker/core';
import { useParams } from 'react-router';
import { QueryView } from '../session/QueryView';
import { MediaSection } from './MediaSection';
import { ProjectHeader } from './ProjectHeader';
import { ProjectUnitsSection } from './ProjectUnitsSection';
import { projectQuery } from './queries';

export function ProjectPage() {
  const { projectId = '' } = useParams();
  const project = useQuery(projectQuery(projectId));
  return (
    <QueryView query={project}>
      {(data) => (
        <div className="flex flex-col gap-6">
          <ProjectHeader project={data} />
          <ProjectUnitsSection project={data} />
          <MediaSection
            ownerKind={CatalogAssetOwnerKind.Project}
            ownerId={data.id}
            roles={[
              CatalogAssetRole.Cover,
              CatalogAssetRole.GalleryImage,
              CatalogAssetRole.BrochurePdf,
              CatalogAssetRole.Document,
            ]}
          />
        </div>
      )}
    </QueryView>
  );
}

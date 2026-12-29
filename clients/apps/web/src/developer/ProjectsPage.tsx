import { useQuery } from '@tanstack/react-query';
import { formatMoney, type Project } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { buttonClass, DataTable, EmptyState, GlassButton, Lines, Meter, useLocale } from '@yallabroker/ui';
import { FileSpreadsheet, FolderKanban, Plus } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { developerCopy } from './copy';
import { listingCopy } from './listingCopy';
import { ProjectStatusPill, VisibilityPill } from './pills';
import { ProjectDialog } from './ProjectDialog';
import { projectsQuery } from './queries';
import { UploadSheetDialog } from './UploadSheetDialog';

export function ProjectsPage() {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const projects = useQuery(projectsQuery);
  const mayCreate = can('projects.create');
  const [creating, setCreating] = useState(params.get('new') === '1');
  const mayUpload = can('units.import_ai');
  const [uploading, setUploading] = useState(false);
  // A project that was created for a sheet opens on the upload, not on its empty building.
  const [withSheet, setWithSheet] = useState(false);
  const newProject = (sheet: boolean) => {
    setUploading(false);
    setWithSheet(sheet);
    setCreating(true);
  };
  const buttons = (
    <div className="s-chips">
      {mayCreate && (
        <GlassButton onClick={() => newProject(false)}>
          <Plus aria-hidden className="size-4" />
          {t.newProject}
        </GlassButton>
      )}
      {mayUpload && (
        <GlassButton variant="warm" onClick={() => setUploading(true)}>
          <FileSpreadsheet aria-hidden className="size-4" />
          {listingCopy[locale].upload}
        </GlassButton>
      )}
    </div>
  );

  return (
    <div className="s-row">
      <QueryView query={projects} shape="cards">
        {(items) =>
          items.length === 0 ? (
            <EmptyState title={t.noProjects} icon={<FolderKanban className="size-7" />}>{buttons}</EmptyState>
          ) : (
            <>
              {buttons}
              <div className="s-row s-g3">{items.map((project) => <ProjectCard key={project.id} project={project} />)}</div>
              {items.length > 1 && <Comparison projects={items} />}
            </>
          )
        }
      </QueryView>
      {creating && mayCreate && (
        <ProjectDialog onClose={() => setCreating(false)} onSaved={(project) => void navigate(`/portal/projects/${project.id}${withSheet ? '/import' : ''}`)} />
      )}
      {uploading && <UploadSheetDialog projects={projects.data ?? []} onNewProject={mayCreate ? () => newProject(true) : undefined} onClose={() => setUploading(false)} />}
    </div>
  );
}

const takenPercent = ({ unitCount, availableCount }: Project) => (unitCount === 0 ? 0 : Math.round(((unitCount - availableCount) / unitCount) * 100));

function ProjectCard({ project }: { project: Project }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const own = developerCopy[locale];
  return (
    <article className="s-card s-lift flex flex-col">
      <div className="s-photo sh">
        <PropertyPhoto src={project.coverImageUrl} alt={project.name} className="size-full" />
        <div className="s-chips absolute start-3 top-3 max-w-[80%]">
          <ProjectStatusPill status={project.status} />
          <VisibilityPill item={project} />
        </div>
      </div>
      <h2 className="s-h2"><bdi>{project.name}</bdi></h2>
      <p className="s-sub mb-3">{project.district}{locale === 'ar' ? '، ' : ', '}{project.city}</p>
      <Lines
        items={[
          { label: own.available, value: `${project.availableCount} / ${project.unitCount}` },
          { label: own.from, value: project.fromPrice === null ? t.noPrice : formatMoney(project.fromPrice, locale, true) },
        ]}
      />
      <div className="mt-3"><Meter percent={takenPercent(project)} /></div>
      <div className="s-chips mt-auto pt-4">
        <Link to={`/portal/projects/${project.id}`} aria-label={`${t.open}: ${project.name}`} className={buttonClass()}>{t.open}</Link>
      </div>
    </article>
  );
}

function Comparison({ projects }: { projects: Project[] }) {
  const { locale } = useLocale();
  const own = developerCopy[locale];
  return (
    <section className="s-card">
      <h2 className="s-h2 mb-2">{own.compare}</h2>
      <DataTable
        label={own.compare}
        rows={projects}
        rowKey={(project) => project.id}
        columns={[
          { key: 'project', header: own.project, cell: (project) => <bdi className="font-medium">{project.name}</bdi> },
          { key: 'available', header: own.available, cell: (project) => `${project.availableCount} / ${project.unitCount}` },
          { key: 'from', header: own.from, cell: (project) => (project.fromPrice === null ? '—' : formatMoney(project.fromPrice, locale, true)) },
          { key: 'taken', header: own.sold, cell: (project) => own.taken(takenPercent(project)) },
        ]}
      />
    </section>
  );
}

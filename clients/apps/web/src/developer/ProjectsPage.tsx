import { useQuery } from '@tanstack/react-query';
import { formatMoney } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { BentoGrid, buttonClass, cn, GlassButton, GlassCard, useLocale } from '@yallabroker/ui';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { resolveProjectPhoto } from '../spatial/demoMedia';
import { ProjectStatusPill, VisibilityPill } from './pills';
import { ProjectDialog } from './ProjectDialog';
import { projectsQuery } from './queries';

export function ProjectsPage() {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const navigate = useNavigate();
  const projects = useQuery(projectsQuery);
  const [creating, setCreating] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      {can('projects.create') && (
        <GlassButton className="self-start" onClick={() => setCreating(true)}>
          <Plus aria-hidden className="size-4" />
          {t.newProject}
        </GlassButton>
      )}
      <QueryView query={projects}>
        {(items) =>
          items.length === 0 ? (
            <GlassCard><p className="py-10 text-center text-ink-soft">{t.noProjects}</p></GlassCard>
          ) : (
            <BentoGrid className="sm:grid-cols-2 xl:grid-cols-3">
              {items.map((project) => (
                <GlassCard key={project.id} interactive className="flex flex-col gap-4 overflow-hidden">
                  <div className="aspect-[16/10] overflow-hidden rounded-panel bg-surface-muted">
                    <img
                      src={resolveProjectPhoto(project.id, project.type)}
                      alt={project.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="size-full object-cover transition-transform duration-500 hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ProjectStatusPill status={project.status} />
                    <VisibilityPill item={project} />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold">{project.name}</h2>
                    <p className="text-sm text-ink-soft">{project.district} · {project.city}</p>
                  </div>
                  <p className="text-sm">
                    {project.fromPrice === null ? t.noPrice : <>{t.from} <strong>{formatMoney(project.fromPrice, locale, true)}</strong></>}
                    <span className="block text-ink-soft">{t.unitsAvailable(project.availableCount, project.unitCount)}</span>
                  </p>
                  <Link to={`/portal/projects/${project.id}`} aria-label={`${t.open}: ${project.name}`} className={cn(buttonClass({ variant: 'glass' }), 'mt-auto')}>
                    {t.open}
                  </Link>
                </GlassCard>
              ))}
            </BentoGrid>
          )
        }
      </QueryView>
      {creating && (
        <ProjectDialog onClose={() => setCreating(false)} onSaved={(project) => void navigate(`/portal/projects/${project.id}`)} />
      )}
    </div>
  );
}

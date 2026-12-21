import { catalog, formatDay, ProjectStatus, VisibilityTargetKind, type Project } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { buttonClass, GlassButton, GlassCard, Modal, Notice, useLocale } from '@yallabroker/ui';
import { Eye, FileSpreadsheet, MessageCircle, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { resolveProjectPhoto } from '../spatial/demoMedia';
import { ConfirmDialog } from '../team/ConfirmDialog';
import { GrantsSection } from './GrantsSection';
import { ProjectStatusPill, VisibilityPill } from './pills';
import { ProjectDialog } from './ProjectDialog';
import { DEVELOPER_KEY } from './queries';
import { VisibilityForm } from './VisibilityForm';
import { WhatsAppDialog } from './WhatsAppDialog';

type ProjectDialogKind = 'edit' | 'visibility' | 'whatsapp' | 'delete';

interface ProjectHeaderProps {
  project: Project;
}

export function ProjectHeader({ project }: ProjectHeaderProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<ProjectDialogKind>();
  const close = () => setDialog(undefined);
  const setStatus = useAction((status: number) => catalog.setProjectStatus(project.id, status), {
    done: t.saved,
    refresh: [DEVELOPER_KEY],
  });
  const remove = useAction(() => catalog.deleteProject(project.id), {
    done: t.deleted,
    refresh: [DEVELOPER_KEY],
    onDone: () => void navigate('/portal/projects', { replace: true }),
  });

  const published = project.status === ProjectStatus.Published;
  const facts = [
    t.projectTypes[project.type],
    project.deliveryDate && `${t.delivery}: ${formatDay(project.deliveryDate, locale)}`,
    project.downPaymentPercent !== null && t.downFact(project.downPaymentPercent),
    project.installmentYears !== null && t.yearsFact(project.installmentYears),
  ].filter(Boolean);

  return (
    <GlassCard className="flex flex-col gap-5">
      <div className="relative h-52 overflow-hidden rounded-panel bg-surface-muted sm:h-64">
        <img
          src={resolveProjectPhoto(project.id, project.type)}
          alt={project.name}
          referrerPolicy="no-referrer"
          className="size-full object-cover"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-white/10"
        />
      </div>
      {setStatus.error && <Notice tone="danger">{setStatus.error}</Notice>}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap gap-2">
            <ProjectStatusPill status={project.status} />
            <VisibilityPill item={project} />
          </div>
          <h2 className="text-2xl font-extrabold wrap-anywhere">{project.name}</h2>
          <p className="mt-1 text-ink-soft">{project.district} · {project.city}</p>
        </div>
        {can('projects.publish') && (
          <div className="flex flex-wrap gap-2">
            {published ? (
              <GlassButton variant="glass" disabled={setStatus.busy} onClick={() => setStatus.run(ProjectStatus.Archived)}>
                {t.archive}
              </GlassButton>
            ) : (
              <GlassButton disabled={setStatus.busy} onClick={() => setStatus.run(ProjectStatus.Published)}>
                {t.publish}
              </GlassButton>
            )}
          </div>
        )}
      </div>
      <p className="text-sm text-ink-soft">{facts.join(' · ')}</p>
      {project.description && <p className="max-w-prose text-sm leading-relaxed wrap-anywhere">{project.description}</p>}
      {project.facilities && (
        <p className="text-sm wrap-anywhere">
          <strong>{t.facilities}:</strong> {project.facilities}
        </p>
      )}
      <div className="flex flex-wrap gap-2 border-t border-hairline pt-5">
        {can('units.import_ai') && (
          <Link to="import" className={buttonClass({ size: 'sm' })}>
            <FileSpreadsheet aria-hidden className="size-4" />
            {t.import.button}
          </Link>
        )}
        {can('posts.whatsapp_broadcast') && (
          <GlassButton variant="glass" size="sm" onClick={() => setDialog('whatsapp')}>
            <MessageCircle aria-hidden className="size-4" />
            {t.whatsApp.button}
          </GlassButton>
        )}
        {(can('visibility.manage_mode') || can('visibility.early_access.toggle')) && (
          <GlassButton variant="glass" size="sm" onClick={() => setDialog('visibility')}>
            <Eye aria-hidden className="size-4" />
            {t.visibility}
          </GlassButton>
        )}
        {can('projects.edit') && (
          <GlassButton variant="glass" size="sm" onClick={() => setDialog('edit')}>
            <Pencil aria-hidden className="size-4" />
            {t.edit}
          </GlassButton>
        )}
        {can('projects.delete') && (
          <GlassButton variant="ghost" size="sm" className="text-danger" onClick={() => setDialog('delete')}>
            <Trash2 aria-hidden className="size-4" />
            {t.delete}
          </GlassButton>
        )}
      </div>

      {dialog === 'edit' && <ProjectDialog project={project} onClose={close} />}
      {dialog === 'whatsapp' && <WhatsAppDialog projectId={project.id} onClose={close} />}
      {dialog === 'visibility' && (
        <Modal open size="wide" onClose={close} closeLabel={t.close} title={t.visibility}>
          <div className="flex flex-col gap-5">
            <VisibilityForm
              item={project}
              onSave={(mode, hours) => catalog.setProjectVisibility(project.id, mode, hours)}
              onDone={close}
            />
            <GrantsSection targetKind={VisibilityTargetKind.Project} targetId={project.id} />
          </div>
        </Modal>
      )}
      {dialog === 'delete' && (
        <ConfirmDialog
          title={`${t.delete}: ${project.name}`}
          text={t.deleteProjectText}
          confirmLabel={t.delete}
          busy={remove.busy}
          error={remove.error}
          onClose={close}
          onConfirm={() => remove.run()}
        />
      )}
    </GlassCard>
  );
}

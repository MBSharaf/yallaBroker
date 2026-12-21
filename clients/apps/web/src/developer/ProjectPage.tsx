import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  catalog, CatalogAssetOwnerKind, CatalogAssetRole, formatDay, formatMoney, ProjectStatus, VisibilityTargetKind,
  type Project, type Unit,
} from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { buttonClass, CheckboxField, DataTable, GlassButton, GlassCard, Modal, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { Eye, FileSpreadsheet, Layers, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { ConfirmDialog } from '../team/ConfirmDialog';
import { BulkUpdateDialog } from './BulkUpdateDialog';
import { optionsOf } from './formValues';
import { GrantsSection } from './GrantsSection';
import { MediaSection } from './MediaSection';
import { ProjectStatusPill, UnitStatusPill, VisibilityPill } from './pills';
import { ProjectDialog } from './ProjectDialog';
import { DEVELOPER_KEY, projectQuery } from './queries';
import { NewUnitDialog, UnitDialog } from './UnitDialog';
import { VisibilityForm } from './VisibilityForm';
import { WhatsAppDialog } from './WhatsAppDialog';

const PAGE_SIZE = 25;

export function ProjectPage() {
  const { projectId = '' } = useParams();
  const project = useQuery(projectQuery(projectId));
  return (
    <QueryView query={project}>
      {(data) => (
        <div className="flex flex-col gap-6">
          <ProjectHeader project={data} />
          <Units project={data} />
          <MediaSection
            ownerKind={CatalogAssetOwnerKind.Project}
            ownerId={data.id}
            roles={[CatalogAssetRole.Cover, CatalogAssetRole.GalleryImage, CatalogAssetRole.BrochurePdf, CatalogAssetRole.Document]}
          />
        </div>
      )}
    </QueryView>
  );
}

type Dialog = 'edit' | 'visibility' | 'whatsapp' | 'delete';

function ProjectHeader({ project }: { project: Project }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog>();
  const close = () => setDialog(undefined);
  const setStatus = useAction((status: number) => catalog.setProjectStatus(project.id, status), { done: t.saved, refresh: [DEVELOPER_KEY] });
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
              <GlassButton variant="glass" disabled={setStatus.busy} onClick={() => setStatus.run(ProjectStatus.Archived)}>{t.archive}</GlassButton>
            ) : (
              <GlassButton disabled={setStatus.busy} onClick={() => setStatus.run(ProjectStatus.Published)}>{t.publish}</GlassButton>
            )}
          </div>
        )}
      </div>
      <p className="text-sm text-ink-soft">{facts.join(' · ')}</p>
      {project.description && <p className="max-w-prose text-sm leading-relaxed wrap-anywhere">{project.description}</p>}
      {project.facilities && <p className="text-sm wrap-anywhere"><strong>{t.facilities}:</strong> {project.facilities}</p>}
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
          <GlassButton variant="ghost" size="sm" className="text-danger!" onClick={() => setDialog('delete')}>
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
            <VisibilityForm item={project} onSave={(mode, hours) => catalog.setProjectVisibility(project.id, mode, hours)} onDone={close} />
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

function Units({ project }: { project: Project }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const [filter, setFilter] = useState({ search: '', status: '', page: 1 });
  const [editing, setEditing] = useState<Unit | 'new'>();
  const [selected, setSelected] = useState<string[]>([]);
  const [bulking, setBulking] = useState(false);
  const toggleSelect = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  const request = { projectId: project.id, search: filter.search, status: filter.status ? Number(filter.status) : undefined, page: filter.page, pageSize: PAGE_SIZE };
  const units = useQuery({
    queryKey: [...DEVELOPER_KEY, 'units', request],
    queryFn: () => catalog.units(request),
    placeholderData: keepPreviousData,
  });

  return (
    <GlassCard className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t.units}</h2>
        <div className="flex flex-wrap gap-2">
          {selected.length > 0 && (
            <GlassButton size="sm" onClick={() => setBulking(true)}>
              <Layers aria-hidden className="size-4" />
              {t.bulk.button(selected.length)}
            </GlassButton>
          )}
          {can('units.create') && (
            <GlassButton variant="glass" onClick={() => setEditing('new')}>
              <Plus aria-hidden className="size-4" />
              {t.newUnit}
            </GlassButton>
          )}
        </div>
      </div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={onFields<'search' | 'status'>((fields) => setFilter({ ...fields, page: 1 }))}>
        <TextField name="search" label={t.search} dir="ltr" maxLength={50} className="min-w-48 flex-1" />
        <SelectField name="status" label={t.status} options={[{ value: '', label: t.allStatuses }, ...optionsOf(t.unitStatus)]} className="min-w-44" />
        <GlassButton type="submit" variant="glass">{t.searchButton}</GlassButton>
      </form>
      <QueryView query={units}>
        {({ items, totalCount }) => {
          const pages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
          return items.length === 0 ? (
            <p className="py-10 text-center text-ink-soft">{t.noUnits}</p>
          ) : (
            <>
              <DataTable
                label={t.units}
                rows={items}
                rowKey={(unit) => unit.id}
                columns={[
                  {
                    key: 'pick',
                    header: '',
                    cell: (unit) => (
                      <CheckboxField
                        label=""
                        aria-label={unit.code}
                        checked={selected.includes(unit.id)}
                        onChange={() => toggleSelect(unit.id)}
                      />
                    ),
                  },
                  { key: 'code', header: t.unit, cell: (unit) => <bdi dir="ltr" className="font-semibold">{unit.code}</bdi> },
                  { key: 'type', header: t.details, cell: (unit) => `${t.unitTypes[unit.type]} · ${unit.areaSqm} ${t.sqm}` },
                  { key: 'price', header: t.fieldPrice, cell: (unit) => <span className="font-semibold tabular-nums">{formatMoney(unit.price, locale)}</span> },
                  { key: 'status', header: t.status, cell: (unit) => <span className="flex gap-2"><UnitStatusPill status={unit.status} /><VisibilityPill item={unit} /></span> },
                  {
                    key: 'action',
                    header: t.action,
                    cell: (unit) => (
                      <GlassButton size="sm" variant="glass" aria-label={`${t.manage}: ${unit.code}`} onClick={() => setEditing(unit)}>{t.manage}</GlassButton>
                    ),
                  },
                ]}
              />
              {pages > 1 && (
                <nav aria-label={t.units} className="flex items-center justify-center gap-4">
                  <GlassButton size="sm" variant="glass" disabled={filter.page <= 1} onClick={() => setFilter({ ...filter, page: filter.page - 1 })}>{t.previous}</GlassButton>
                  <span className="text-sm text-ink-soft tabular-nums">{t.page(filter.page, pages)}</span>
                  <GlassButton size="sm" variant="glass" disabled={filter.page >= pages} onClick={() => setFilter({ ...filter, page: filter.page + 1 })}>{t.next}</GlassButton>
                </nav>
              )}
            </>
          );
        }}
      </QueryView>
      {editing === 'new' && <NewUnitDialog projectId={project.id} onClose={() => setEditing(undefined)} />}
      {editing && editing !== 'new' && <UnitDialog unit={editing} onClose={() => setEditing(undefined)} />}
      {bulking && (
        <BulkUpdateDialog
          unitIds={selected}
          onClose={() => setBulking(false)}
          onDone={() => {
            setBulking(false);
            setSelected([]);
          }}
        />
      )}
    </GlassCard>
  );
}

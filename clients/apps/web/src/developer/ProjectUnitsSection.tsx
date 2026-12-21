import { useQuery } from '@tanstack/react-query';
import { formatMoney, type Project, type Unit } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { CheckboxField, DataTable, GlassButton, GlassCard, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { Layers, Plus } from 'lucide-react';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { resolveUnitPhoto } from '../spatial/demoMedia';
import { BulkUpdateDialog } from './BulkUpdateDialog';
import { optionsOf } from './formValues';
import { UnitStatusPill, VisibilityPill } from './pills';
import { unitsQuery } from './queries';
import { NewUnitDialog, UnitDialog } from './UnitDialog';

const PAGE_SIZE = 25;

interface ProjectUnitsSectionProps {
  project: Project;
}

export function ProjectUnitsSection({ project }: ProjectUnitsSectionProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const [filter, setFilter] = useState({ search: '', status: '', page: 1 });
  const [editing, setEditing] = useState<Unit | 'new'>();
  const [selected, setSelected] = useState<string[]>([]);
  const [bulking, setBulking] = useState(false);

  const handleToggleSelect = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));

  const units = useQuery(
    unitsQuery({
      projectId: project.id,
      search: filter.search,
      status: filter.status ? Number(filter.status) : undefined,
      page: filter.page,
      pageSize: PAGE_SIZE,
    }),
  );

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
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={onFields<'search' | 'status'>((fields) => setFilter({ ...fields, page: 1 }))}
      >
        <TextField name="search" label={t.search} dir="ltr" maxLength={50} className="min-w-48 flex-1" />
        <SelectField
          name="status"
          label={t.status}
          options={[{ value: '', label: t.allStatuses }, ...optionsOf(t.unitStatus)]}
          className="min-w-44"
        />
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
                        onChange={() => handleToggleSelect(unit.id)}
                      />
                    ),
                  },
                  {
                    key: 'code',
                    header: t.unit,
                    cell: (unit) => (
                      <div className="flex items-center gap-2.5">
                        <img
                          src={resolveUnitPhoto(unit.id, unit.projectId)}
                          alt={unit.code}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="size-10 shrink-0 rounded-xl object-cover shadow-xs"
                        />
                        <bdi dir="ltr" className="font-bold">{unit.code}</bdi>
                      </div>
                    ),
                  },
                  { key: 'type', header: t.details, cell: (unit) => `${t.unitTypes[unit.type]} · ${unit.areaSqm} ${t.sqm}` },
                  { key: 'price', header: t.fieldPrice, cell: (unit) => <span className="font-semibold tabular-nums">{formatMoney(unit.price, locale)}</span> },
                  { key: 'status', header: t.status, cell: (unit) => <span className="flex gap-2"><UnitStatusPill status={unit.status} /><VisibilityPill item={unit} /></span> },
                  {
                    key: 'action',
                    header: t.action,
                    cell: (unit) => (
                      <GlassButton size="sm" variant="glass" aria-label={`${t.manage}: ${unit.code}`} onClick={() => setEditing(unit)}>
                        {t.manage}
                      </GlassButton>
                    ),
                  },
                ]}
              />
              {pages > 1 && (
                <nav aria-label={t.units} className="flex items-center justify-center gap-4">
                  <GlassButton size="sm" variant="glass" disabled={filter.page <= 1} onClick={() => setFilter({ ...filter, page: filter.page - 1 })}>
                    {t.previous}
                  </GlassButton>
                  <span className="text-sm text-ink-soft tabular-nums">{t.page(filter.page, pages)}</span>
                  <GlassButton size="sm" variant="glass" disabled={filter.page >= pages} onClick={() => setFilter({ ...filter, page: filter.page + 1 })}>
                    {t.next}
                  </GlassButton>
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

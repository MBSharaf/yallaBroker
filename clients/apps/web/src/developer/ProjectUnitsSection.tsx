import { useQuery } from '@tanstack/react-query';
import { companyControl, formatMoney, VisibilityMode, type Project, type Unit } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { buttonClass, CheckboxField, DataTable, GlassButton, GlassCard, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { FileSpreadsheet, Layers, Plus } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { Link } from 'react-router';
import { onFields } from '../account/onFields';
import { ExcelButton } from '../control/ExcelButton';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { BulkUpdateDialog } from './BulkUpdateDialog';
import { optionsOf } from './formValues';
import { listingCopy } from './listingCopy';
import { UnitStatusPill, VisibilityPill } from './pills';
import { unitsQuery } from './queries';
import { NewUnitDialog, UnitDialog } from './UnitDialog';

const PAGE_SIZE = 25;

interface ProjectUnitsSectionProps {
  project: Project;
  /** Opens the unit in the panel beside the building. */
  onPick: (unitId: string) => void;
}

export function ProjectUnitsSection({ project, onPick }: ProjectUnitsSectionProps) {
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
        <h2 className="text-lg font-semibold">{t.units}</h2>
        <div className="flex flex-wrap gap-2">
          {selected.length > 0 && (
            <GlassButton size="sm" onClick={() => setBulking(true)}>
              <Layers aria-hidden className="size-4" />
              {t.bulk.button(selected.length)}
            </GlassButton>
          )}
          {can('units.export') && <ExcelButton name="units" load={(lang) => companyControl.unitsFile(project.id, lang)} />}
          {can('units.import_ai') && (
            <Link to="import" className={buttonClass({ variant: 'warm' })}>
              <FileSpreadsheet aria-hidden className="size-4" />
              {listingCopy[locale].upload}
            </Link>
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
      <QueryView query={units} shape="table">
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
                    header: t.bulk.select,
                    headerHidden: true,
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
                      <span className="s-who">
                        <PropertyPhoto src={unit.coverImageUrl} alt="" className="s-thumb" />
                        <button type="button" className="s-link" onClick={() => onPick(unit.id)}><bdi dir="ltr" className="whitespace-nowrap">{unit.code}</bdi></button>
                      </span>
                    ),
                  },
                  { key: 'type', header: t.type, cell: (unit) => t.unitTypes[unit.type] },
                  { key: 'area', header: t.area, cell: (unit) => `${unit.areaSqm} ${t.sqm}` },
                  { key: 'floor', header: t.floor, cell: (unit) => unit.floor || '–' },
                  { key: 'price', header: t.fieldPrice, cell: (unit) => <span className="font-semibold tabular-nums">{formatMoney(unit.price, locale)}</span> },
                  { key: 'who', header: t.visibility, cell: (unit) => (unit.visibilityMode === VisibilityMode.Public ? t.visibilityModes[VisibilityMode.Public]?.title : <VisibilityPill item={unit} />) },
                  { key: 'commission', header: t.import.fields.commission ?? '', cell: (unit) => (unit.commissionPercent == null ? '–' : `${unit.commissionPercent}%`) },
                  { key: 'status', header: t.status, cell: (unit) => <UnitStatusPill status={unit.status} /> },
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

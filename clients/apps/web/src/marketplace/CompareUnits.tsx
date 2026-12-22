import { formatMoney, type MarketplaceUnitCard } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { DataTable, GlassButton, Modal, useLocale } from '@yallabroker/ui';
import { useState, type ReactNode } from 'react';
import { marketCopy } from './copy';

export const MAX_COMPARED = 3;

interface Row {
  key: string;
  label: string;
  cells: ReactNode[];
}

/** The bar that appears once a unit is chosen, and the table that puts the chosen units side by side. */
export function CompareUnits({ units, onClear }: { units: MarketplaceUnitCard[]; onClear: () => void }) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const mkt = marketplaceCopy[locale];
  const [open, setOpen] = useState(false);
  if (units.length === 0) return null;

  const row = (key: keyof typeof t.rows, cell: (unit: MarketplaceUnitCard) => ReactNode): Row => ({ key, label: t.rows[key], cells: units.map(cell) });
  const rows = [
    row('price', (unit) => <strong className="font-semibold">{formatMoney(unit.price, locale)}</strong>),
    row('perMeter', (unit) => formatMoney(Math.round(unit.price / unit.areaSqm), locale)),
    row('area', (unit) => mkt.areaSqm(unit.areaSqm)),
    row('rooms', (unit) => unit.bedrooms ?? '—'),
    row('floor', (unit) => unit.floor ?? '—'),
    row('finishing', (unit) => unit.finishing ?? '—'),
    row('project', (unit) => <bdi>{unit.projectName}</bdi>),
  ];
  return (
    <div className="s-card sticky bottom-20 z-20 flex flex-wrap items-center gap-3 p-3! md:bottom-4">
      <p role="status" className="me-auto ps-2 font-medium">{t.compareHint(units.length)}</p>
      <GlassButton disabled={units.length < 2} onClick={() => setOpen(true)}>{t.compareNow}</GlassButton>
      <GlassButton variant="glass" onClick={onClear}>{t.clear}</GlassButton>
      <Modal open={open} size="wide" onClose={() => setOpen(false)} closeLabel={catalogCopy[locale].close} title={t.compareTitle}>
        <DataTable
          label={t.compareTitle}
          rows={rows}
          rowKey={(item) => item.key}
          columns={[
            { key: 'label', header: '', cell: (item) => <span className="s-sub">{item.label}</span> },
            ...units.map((unit, index) => ({ key: unit.id, header: unit.code, cell: (item: Row) => item.cells[index] })),
          ]}
        />
      </Modal>
    </div>
  );
}

import {
  catalog,
  formatMoney,
  ImportRowKind,
  ImportStatus,
  isUnitExtra,
  type ImportRow,
  type PriceSheetImport,
} from '@yallabroker/core';
import { catalogCopy, unitExtraText } from '@yallabroker/core/copy';
import {
  buttonClass,
  CheckboxField,
  DataTable,
  GlassButton,
  GlassCard,
  Modal,
  Notice,
  StatusPill,
  useLocale,
  type StatusPillProps,
} from '@yallabroker/ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { useAction } from '../session/useAction';
import { ImportColumnMapping } from './ImportColumnMapping';
import { listingCopy } from './listingCopy';
import { DEVELOPER_KEY } from './queries';

const SHOWN_ROWS = 200;
const TONE: Record<number, StatusPillProps['tone']> = {
  [ImportRowKind.New]: 'success',
  [ImportRowKind.Changed]: 'gold',
  [ImportRowKind.Error]: 'danger',
};
/** What needs attention comes first. */
const ORDER = [ImportRowKind.Error, ImportRowKind.Changed, ImportRowKind.New, ImportRowKind.Unchanged] as number[];

interface ImportReviewSectionProps {
  preview: PriceSheetImport;
  onChange: (preview: PriceSheetImport | undefined) => void;
}

export function ImportReviewSection({ preview, onChange }: ImportReviewSectionProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const [skipErrors, setSkipErrors] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const confirm = useAction(() => catalog.confirmImport(preview.id, skipErrors), {
    refresh: [DEVELOPER_KEY],
    onDone: (saved) => {
      setConfirming(false);
      onChange(saved);
    },
  });
  const cancel = useAction(() => catalog.cancelImport(preview.id), { onDone: () => onChange(undefined) });

  const total = preview.newCount + preview.changedCount;
  const reopened = preview.rows.filter((row) => row.reopensUnit).length;
  const rows = preview.rows.toSorted((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.rowNumber - b.rowNumber);

  if (preview.status === ImportStatus.Committed) {
    return (
      <Notice
        tone="success"
        action={
          <Link to={`/portal/projects/${preview.projectId}`} className={buttonClass({ variant: 'glass', size: 'sm' })}>
            {t.units}
          </Link>
        }
      >
        {t.import.done(total)}
      </Notice>
    );
  }

  return (
    <>
      <ImportColumnMapping preview={preview} onChange={onChange} />
      <GlassCard className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">{t.import.review}</h2>
          <div className="flex flex-wrap gap-2">
            <StatusPill tone={preview.readByAi ? 'lime' : 'neutral'}>{preview.readByAi ? listingCopy[locale].byAi : listingCopy[locale].bySystem}</StatusPill>
            <StatusPill tone="success">{`${preview.newCount} ${t.import.counts.new}`}</StatusPill>
            <StatusPill tone="gold">{`${preview.changedCount} ${t.import.counts.changed}`}</StatusPill>
            <StatusPill>{`${preview.unchangedCount} ${t.import.counts.unchanged}`}</StatusPill>
            {preview.errorCount > 0 && <StatusPill tone="danger">{`${preview.errorCount} ${t.import.counts.errors}`}</StatusPill>}
          </div>
        </div>
        {reopened > 0 && <Notice tone="danger">{t.import.reopenWarning(reopened)}</Notice>}
        {preview.missingFromFileCount > 0 && <p className="text-sm text-ink-soft">{t.import.missing(preview.missingFromFileCount)}</p>}
        <DataTable
          label={t.import.changes}
          rows={rows.slice(0, SHOWN_ROWS)}
          rowKey={(row) => String(row.rowNumber)}
          columns={[
            { key: 'row', header: t.import.row, cell: (row) => <span className="text-ink-soft tabular-nums">{row.rowNumber}</span> },
            { key: 'code', header: t.unit, cell: (row) => <bdi dir="ltr" className="font-semibold">{row.code}</bdi> },
            { key: 'kind', header: t.import.kind, cell: (row) => <StatusPill tone={TONE[row.kind]}>{t.import.kinds[row.kind]}</StatusPill> },
            { key: 'changes', header: t.import.changes, cell: (row) => <RowChanges row={row} /> },
          ]}
        />
        {rows.length > SHOWN_ROWS && <p className="text-sm text-ink-soft">{t.import.showing(SHOWN_ROWS, rows.length)}</p>}
        {preview.errorCount > 0 && total > 0 && (
          <CheckboxField label={t.import.skipErrors(preview.errorCount)} checked={skipErrors} onChange={(event) => setSkipErrors(event.target.checked)} />
        )}
        {total === 0 && <Notice tone="gold">{t.import.nothing}</Notice>}
        <div className="flex flex-wrap justify-end gap-3">
          <GlassButton variant="glass" disabled={cancel.busy} onClick={() => cancel.run()}>{t.import.cancel}</GlassButton>
          <GlassButton disabled={total === 0 || (preview.errorCount > 0 && !skipErrors)} onClick={() => setConfirming(true)}>
            {t.import.confirm(total)}
          </GlassButton>
        </div>
      </GlassCard>
      {confirming && (
        <Modal open onClose={() => setConfirming(false)} closeLabel={t.close} title={t.import.confirmTitle} description={t.import.confirmText}>
          <div className="flex flex-col gap-4">
            {confirm.error && <Notice tone="danger">{confirm.error}</Notice>}
            <GlassButton disabled={confirm.busy} onClick={() => confirm.run()}>{t.import.confirm(total)}</GlassButton>
          </div>
        </Modal>
      )}
    </>
  );
}

function RowChanges({ row }: { row: ImportRow }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const show = (field: string, value: string | null) => {
    if (value === null) return '–';
    if (field === 'price' || field === 'downPayment') return formatMoney(Number(value), locale);
    if (field === 'commission') return `${value}%`;
    if (field === 'photos') return listingCopy[locale].photos(value);
    if (field === 'status') return t.unitStatus[Number(value)];
    if (field === 'type') return t.unitTypes[Number(value)];
    if (isUnitExtra(field)) return unitExtraText(field, value, locale);
    return value;
  };
  if (row.errorCode) return <span className="text-danger">{t.import.errors[row.errorCode] ?? row.errorCode}</span>;
  return (
    <ul className="flex flex-col gap-1">
      {row.changes.map((change) => (
        <li key={change.field} className="tabular-nums">
          <span className="text-ink-soft">{t.import.fields[change.field]}: </span>
          {row.kind === ImportRowKind.Changed && <del className="text-ink-soft">{show(change.field, change.old)}</del>}{' '}
          <ins className="font-semibold no-underline">{show(change.field, change.new)}</ins>
        </li>
      ))}
      {row.reopensUnit && <li className="font-semibold text-danger">{t.import.reopens}</li>}
    </ul>
  );
}

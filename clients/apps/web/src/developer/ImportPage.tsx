import { useQuery } from '@tanstack/react-query';
import {
  catalog, formatMoney, IMPORT_FIELDS, ImportRowKind, ImportStatus, PRICE_SHEET_TYPES, toUploadFile,
  type ImportRow, type PriceSheetImport,
} from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { buttonClass, CheckboxField, DataTable, FileDrop, GlassButton, GlassCard, Modal, Notice, SelectField, StatusPill, useLocale, type StatusPillProps } from '@yallabroker/ui';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { onFields } from '../account/onFields';
import { useAction } from '../session/useAction';
import { DEVELOPER_KEY, projectQuery } from './queries';

const SHOWN_ROWS = 200;
const TONE: Record<number, StatusPillProps['tone']> = {
  [ImportRowKind.New]: 'success',
  [ImportRowKind.Changed]: 'gold',
  [ImportRowKind.Error]: 'danger',
};
/** What needs attention comes first. */
const ORDER = [ImportRowKind.Error, ImportRowKind.Changed, ImportRowKind.New, ImportRowKind.Unchanged] as number[];

export function ImportPage() {
  const { projectId = '' } = useParams();
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const project = useQuery(projectQuery(projectId)).data;
  const [preview, setPreview] = useState<PriceSheetImport>();
  const [fileName, setFileName] = useState<string>();
  const [wrongType, setWrongType] = useState(false);
  const upload = useAction((file: File) => catalog.uploadPriceSheet(projectId, toUploadFile(file)), { onDone: setPreview });

  return (
    <div className="flex flex-col gap-6">
      <GlassCard className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-bold">{t.import.title}{project && `: ${project.name}`}</h2>
          <p className="mt-1 max-w-prose text-sm text-ink-soft">{t.import.intro}</p>
        </div>
        <FileDrop
          label={t.import.file}
          hint={t.import.hint}
          accept={PRICE_SHEET_TYPES.join(',')}
          fileName={fileName}
          error={wrongType ? t.import.wrongType : upload.error}
          labels={{ prompt: t.import.prompt, replace: t.import.replace }}
          onSelect={(file) => {
            const accepted = PRICE_SHEET_TYPES.some((type) => file.name.toLowerCase().endsWith(type));
            setWrongType(!accepted);
            setPreview(undefined);
            if (!accepted) return;
            setFileName(file.name);
            upload.run(file);
          }}
        />
        {upload.busy && <p role="status" className="text-sm text-ink-soft">{t.import.reading}</p>}
      </GlassCard>
      {preview && <Review key={preview.id} preview={preview} onChange={setPreview} />}
    </div>
  );
}

interface ReviewProps {
  preview: PriceSheetImport;
  onChange: (preview: PriceSheetImport | undefined) => void;
}

function Review({ preview, onChange }: ReviewProps) {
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
      <Notice tone="success" action={<Link to={`/portal/projects/${preview.projectId}`} className={buttonClass({ variant: 'glass', size: 'sm' })}>{t.units}</Link>}>
        {t.import.done(total)}
      </Notice>
    );
  }

  return (
    <>
      <ColumnMapping preview={preview} onChange={onChange} />
      <GlassCard className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-bold">{t.import.review}</h2>
          <div className="flex flex-wrap gap-2">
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
          <GlassButton disabled={total === 0 || (preview.errorCount > 0 && !skipErrors)} onClick={() => setConfirming(true)}>{t.import.confirm(total)}</GlassButton>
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
    if (field === 'status') return t.unitStatus[Number(value)];
    if (field === 'type') return t.unitTypes[Number(value)];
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

function ColumnMapping({ preview, onChange }: ReviewProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const remap = useAction((mapping: Record<string, string>) => catalog.remapImport(preview.id, mapping), { onDone: onChange });
  const options = [{ value: '', label: t.import.notInFile }, ...preview.headers.map((header) => ({ value: header, label: header }))];
  return (
    <GlassCard>
      <details open={!preview.mapping.code || !preview.mapping.price}>
        <summary className="cursor-pointer text-lg font-bold">{t.import.columns}</summary>
        <p className="mt-1 mb-5 text-sm text-ink-soft">{t.import.columnsText}</p>
        {remap.error && <Notice tone="danger">{remap.error}</Notice>}
        <form
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={onFields<string>((fields) => remap.run(Object.fromEntries(Object.entries(fields).filter(([, header]) => header))))}
        >
          {IMPORT_FIELDS.map((field) => (
            <SelectField key={field} name={field} label={t.import.fields[field] ?? field} defaultValue={preview.mapping[field] ?? ''} options={options} />
          ))}
          <GlassButton type="submit" variant="glass" disabled={remap.busy} className="self-end">{t.import.apply}</GlassButton>
        </form>
      </details>
    </GlassCard>
  );
}

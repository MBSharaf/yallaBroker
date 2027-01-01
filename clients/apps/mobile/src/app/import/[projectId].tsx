import { useQuery } from '@tanstack/react-query';
import { catalog, formatMoney, IMPORT_FIELDS, ImportRowKind, ImportStatus, isUnitExtra, PRICE_SHEET_TYPES, type ImportRow, type PriceSheetImport } from '@yallabroker/core';
import { catalogCopy, listingCopy, unitExtraText } from '@yallabroker/core/copy';
import { useLocalSearchParams } from 'expo-router';
import FileSpreadsheet from 'lucide-react-native/icons/file-spreadsheet';
import { useState } from 'react';
import { View } from 'react-native';
import { DEVELOPER_KEY } from '../../developer/queries';
import { useLocale } from '../../session/locale';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { Notice, Pill } from '../../ui/Pill';
import { pickDocument } from '../../ui/pickDocument';
import { Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const SHOWN_ROWS = 50;
const TONE: Record<number, 'success' | 'gold' | 'danger'> = { [ImportRowKind.New]: 'success', [ImportRowKind.Changed]: 'gold', [ImportRowKind.Error]: 'danger' };
const ORDER = [ImportRowKind.Error, ImportRowKind.Changed, ImportRowKind.New, ImportRowKind.Unchanged] as number[];

export default function ImportScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const project = useQuery({ queryKey: [...DEVELOPER_KEY, 'project', projectId], queryFn: () => catalog.project(projectId) }).data;
  const [preview, setPreview] = useState<PriceSheetImport>();
  const [wrongType, setWrongType] = useState(false);
  const upload = useAction(
    async () => {
      // Phones name spreadsheet types in many ways, so the choice is checked by its ending instead.
      const file = await pickDocument('*/*');
      if (!file) return undefined;
      const accepted = PRICE_SHEET_TYPES.some((type) => file.name.toLowerCase().endsWith(type));
      setWrongType(!accepted);
      return accepted ? catalog.uploadPriceSheet(projectId, file) : undefined;
    },
    { onDone: (result) => result && setPreview(result) },
  );

  return (
    <Screen title={t.import.title} subtitle={project?.name}>
      <Card>
        <Txt look="small" color={colors.slate600}>{t.import.intro}</Txt>
        <Txt look="small" color={colors.slate600}>{listingCopy[locale].columns}</Txt>
        {(wrongType || upload.error) && <Notice tone="danger">{upload.error ?? t.import.wrongType}</Notice>}
        <Button icon={FileSpreadsheet} variant={preview ? 'glass' : 'primary'} label={preview ? t.import.replace : t.import.button} busy={upload.busy} onPress={() => upload.run()} />
        <Txt look="small" color={colors.slate600}>{t.import.hint}</Txt>
      </Card>
      {preview && <Review key={preview.id} preview={preview} onChange={setPreview} />}
    </Screen>
  );
}

interface ReviewProps {
  preview: PriceSheetImport;
  onChange: (preview: PriceSheetImport | undefined) => void;
}

function Review({ preview, onChange }: ReviewProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const [skip, setSkip] = useState<'no' | 'yes'>('no');
  const confirm = useAction(() => catalog.confirmImport(preview.id, skip === 'yes'), { refresh: [DEVELOPER_KEY], onDone: onChange });
  const cancel = useAction(() => catalog.cancelImport(preview.id), { onDone: () => onChange(undefined) });
  const total = preview.newCount + preview.changedCount;
  const reopened = preview.rows.filter((row) => row.reopensUnit).length;
  const rows = [...preview.rows].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.rowNumber - b.rowNumber);
  if (preview.status === ImportStatus.Committed) return <Notice tone="success">{t.import.done(total)}</Notice>;

  return (
    <>
      <ColumnMapper preview={preview} onChange={onChange} />
      <Txt look="heading">{t.import.review}</Txt>
      <Pill tone={preview.readByAi ? 'gold' : 'neutral'} label={preview.readByAi ? listingCopy[locale].byAi : listingCopy[locale].bySystem} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pill tone="success" label={`${preview.newCount} ${t.import.counts.new}`} />
        <Pill tone="gold" label={`${preview.changedCount} ${t.import.counts.changed}`} />
        <Pill label={`${preview.unchangedCount} ${t.import.counts.unchanged}`} />
        {preview.errorCount > 0 && <Pill tone="danger" label={`${preview.errorCount} ${t.import.counts.errors}`} />}
      </View>
      {reopened > 0 && <Notice tone="danger">{t.import.reopenWarning(reopened)}</Notice>}
      {preview.missingFromFileCount > 0 && <Txt look="small" color={colors.slate600}>{t.import.missing(preview.missingFromFileCount)}</Txt>}
      {rows.slice(0, SHOWN_ROWS).map((row) => <RowCard key={row.rowNumber} row={row} />)}
      {rows.length > SHOWN_ROWS && <Txt look="small" color={colors.slate600}>{t.import.showing(SHOWN_ROWS, rows.length)}</Txt>}
      {preview.errorCount > 0 && total > 0 && (
        <Choices label={t.import.skipErrors(preview.errorCount)} value={skip} onChange={setSkip} options={[{ value: 'no', label: t.no }, { value: 'yes', label: t.yes }]} />
      )}
      {total === 0 && <Notice tone="gold">{t.import.nothing}</Notice>}
      {confirm.error && <Notice tone="danger">{confirm.error}</Notice>}
      <Txt look="small" color={colors.slate600}>{t.import.confirmText}</Txt>
      <Button label={t.import.confirm(total)} busy={confirm.busy} disabled={total === 0 || (preview.errorCount > 0 && skip === 'no')} onPress={() => confirm.run()} />
      <Button variant="danger" label={t.import.cancel} busy={cancel.busy} onPress={() => cancel.run()} />
    </>
  );
}

function RowCard({ row }: { row: ImportRow }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const show = (field: string, value: string | null) => {
    if (value === null) return '–';
    if (field === 'price' || field === 'downPayment') return formatMoney(Number(value), locale);
    if (field === 'status') return t.unitStatus[Number(value)];
    if (field === 'commission') return `${value}%`;
    if (field === 'photos') return listingCopy[locale].photos(value);
    if (field === 'type') return t.unitTypes[Number(value)];
    if (isUnitExtra(field)) return unitExtraText(field, value, locale);
    return value;
  };
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
        <Txt code bold>{row.code ?? `${t.import.row} ${row.rowNumber}`}</Txt>
        <Pill tone={TONE[row.kind]} label={t.import.kinds[row.kind] ?? ''} />
      </View>
      {row.errorCode && <Txt look="small" color={colors.danger}>{t.import.errors[row.errorCode] ?? row.errorCode}</Txt>}
      {row.changes.map((change) => (
        <Txt key={change.field} look="small">
          {t.import.fields[change.field]}: {row.kind === ImportRowKind.Changed ? `${show(change.field, change.old)} › ` : ''}{show(change.field, change.new)}
        </Txt>
      ))}
      {row.reopensUnit && <Txt look="small" bold color={colors.danger}>{t.import.reopens}</Txt>}
    </Card>
  );
}

function ColumnMapper({ preview, onChange }: ReviewProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const [open, setOpen] = useState(!preview.mapping.code || !preview.mapping.price);
  const [mapping, setMapping] = useState<Record<string, string>>(preview.mapping);
  const remap = useAction(() => {
    const clean = Object.fromEntries(Object.entries(mapping).filter(([, header]) => header));
    return catalog.remapImport(preview.id, clean);
  }, { onDone: onChange });

  return (
    <Card>
      <Button variant="glass" small label={t.import.columns} onPress={() => setOpen((prev) => !prev)} />
      {open && (
        <>
          <Txt look="small" color={colors.slate600}>{t.import.columnsText}</Txt>
          {remap.error && <Notice tone="danger">{remap.error}</Notice>}
          {IMPORT_FIELDS.map((field) => (
            <Choices
              key={field}
              label={t.import.fields[field] ?? field}
              value={mapping[field] ?? ''}
              options={[
                { value: '', label: t.import.notInFile },
                ...preview.headers.map((header) => ({ value: header, label: header })),
              ]}
              onChange={(value) => setMapping((prev) => ({ ...prev, [field]: value }))}
            />
          ))}
          <Button label={t.import.apply} busy={remap.busy} onPress={() => remap.run()} />
        </>
      )}
    </Card>
  );
}

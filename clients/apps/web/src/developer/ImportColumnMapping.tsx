import { catalog, IMPORT_FIELDS, type PriceSheetImport } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, SelectField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { useAction } from '../session/useAction';

interface ImportColumnMappingProps {
  preview: PriceSheetImport;
  onChange: (preview: PriceSheetImport | undefined) => void;
}

export function ImportColumnMapping({ preview, onChange }: ImportColumnMappingProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const remap = useAction((mapping: Record<string, string>) => catalog.remapImport(preview.id, mapping), {
    onDone: onChange,
  });
  const options = [
    { value: '', label: t.import.notInFile },
    ...preview.headers.map((header) => ({ value: header, label: header })),
  ];

  return (
    <GlassCard>
      <details open={!preview.mapping.code || !preview.mapping.price}>
        <summary className="cursor-pointer text-lg font-semibold">{t.import.columns}</summary>
        <p className="mt-1 mb-5 text-sm text-ink-soft">{t.import.columnsText}</p>
        {remap.error && <Notice tone="danger">{remap.error}</Notice>}
        <form
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={onFields<string>((fields) =>
            remap.run(Object.fromEntries(Object.entries(fields).filter(([, header]) => header))),
          )}
        >
          {IMPORT_FIELDS.map((field) => (
            <SelectField
              key={field}
              name={field}
              label={t.import.fields[field] ?? field}
              defaultValue={preview.mapping[field] ?? ''}
              options={options}
            />
          ))}
          <GlassButton type="submit" variant="glass" disabled={remap.busy} className="self-end">
            {t.import.apply}
          </GlassButton>
        </form>
      </details>
    </GlassCard>
  );
}

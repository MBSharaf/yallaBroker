import type { Unit, UnitInput } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { numberOrNull, optionsOf, textOrNull } from './formValues';

type UnitField = keyof UnitInput | 'price';

interface UnitFormProps {
  unit?: Unit;
  busy: boolean;
  error?: string;
  onSubmit: (input: UnitInput, price: number) => void;
}

export function UnitForm({ unit, busy, error, onSubmit }: UnitFormProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];

  return (
    <form
      className="grid gap-5 sm:grid-cols-2"
      onSubmit={onFields<UnitField>((fields) =>
        onSubmit(
          {
            code: fields.code,
            type: Number(fields.type),
            areaSqm: Number(fields.areaSqm),
            bedrooms: numberOrNull(fields.bedrooms),
            bathrooms: numberOrNull(fields.bathrooms),
            floor: textOrNull(fields.floor),
            view: textOrNull(fields.view),
            finishing: textOrNull(fields.finishing),
            downPayment: numberOrNull(fields.downPayment),
            installmentYears: numberOrNull(fields.installmentYears),
            commissionPercent: numberOrNull(fields.commissionPercent),
            description: textOrNull(fields.description),
          },
          Number(fields.price),
        ),
      )}
    >
      {error && <div className="sm:col-span-2"><Notice tone="danger">{error}</Notice></div>}
      <TextField name="code" label={t.code} dir="ltr" defaultValue={unit?.code} maxLength={50} required />
      <SelectField name="type" label={t.type} defaultValue={String(unit?.type ?? 1)} options={optionsOf(t.unitTypes)} />
      {!unit && <TextField name="price" label={t.price} type="number" min={1} step="0.01" required />}
      <TextField name="areaSqm" label={t.area} type="number" min={0.01} step="0.01" defaultValue={unit?.areaSqm} required />
      <TextField name="downPayment" label={t.downPayment} type="number" min={0} step="0.01" defaultValue={unit?.downPayment ?? ''} />
      <TextField name="installmentYears" label={t.unitYears} type="number" min={0} max={30} defaultValue={unit?.installmentYears ?? ''} />
      <TextField name="commissionPercent" label={t.unitCommission} type="number" min={0} max={100} step="0.01" defaultValue={unit?.commissionPercent ?? ''} />
      <TextField name="bedrooms" label={t.bedrooms} type="number" min={0} max={50} defaultValue={unit?.bedrooms ?? ''} />
      <TextField name="bathrooms" label={t.bathrooms} type="number" min={0} max={50} defaultValue={unit?.bathrooms ?? ''} />
      <TextField name="floor" label={t.floor} defaultValue={unit?.floor ?? ''} maxLength={50} />
      <TextField name="view" label={t.view} defaultValue={unit?.view ?? ''} maxLength={100} />
      <TextField name="finishing" label={t.finishing} defaultValue={unit?.finishing ?? ''} maxLength={100} />
      <TextField name="description" label={t.description} defaultValue={unit?.description ?? ''} maxLength={2000} className="sm:col-span-2" />
      <GlassButton type="submit" disabled={busy} className="sm:col-span-2">{t.save}</GlassButton>
    </form>
  );
}

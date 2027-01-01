import { readUnitExtras, unitExtraValues, type Unit, type UnitExtraField, type UnitInput } from '@yallabroker/core';
import { catalogCopy, unitExtraOptions, unitExtrasCopy } from '@yallabroker/core/copy';
import { GlassButton, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { numberOrNull, optionsOf, textOrNull } from './formValues';

type UnitField = Exclude<keyof UnitInput, 'extras'> | UnitExtraField | 'price';

interface UnitFormProps {
  unit?: Unit;
  busy: boolean;
  error?: string;
  onSubmit: (input: UnitInput, price: number) => void;
}

export function UnitForm({ unit, busy, error, onSubmit }: UnitFormProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const own = unitExtrasCopy[locale];
  const extras = unitExtraValues(unit?.extras);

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
            extras: readUnitExtras(fields),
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
      <TextField name="commissionPercent" label={t.unitCommission} type="number" min={0} max={100} step="0.01" defaultValue={unit?.commissionPercent ?? ''} />
      <TextField name="bedrooms" label={t.bedrooms} type="number" min={0} max={50} defaultValue={unit?.bedrooms ?? ''} />
      <TextField name="bathrooms" label={t.bathrooms} type="number" min={0} max={50} defaultValue={unit?.bathrooms ?? ''} />
      <TextField name="view" label={t.view} defaultValue={unit?.view ?? ''} maxLength={100} />
      <TextField name="finishing" label={t.finishing} defaultValue={unit?.finishing ?? ''} maxLength={100} />

      <h3 className="s-h2 mt-2 sm:col-span-2">{own.place}</h3>
      <TextField name="phase" label={own.labels.phase} defaultValue={extras.phase} maxLength={100} />
      <TextField name="building" label={own.labels.building} defaultValue={extras.building} maxLength={50} />
      <TextField name="floor" label={t.floor} defaultValue={unit?.floor ?? ''} maxLength={50} />
      <TextField name="floorPosition" label={own.labels.floorPosition} defaultValue={extras.floorPosition} maxLength={50} />
      <SelectField name="facesStreet" label={own.labels.facesStreet} defaultValue={extras.facesStreet} options={unitExtraOptions('facesStreet', locale)} />
      <TextField name="facing" label={own.labels.facing} defaultValue={extras.facing} maxLength={50} />
      <TextField name="modelCode" label={own.labels.modelCode} dir="ltr" defaultValue={extras.modelCode} maxLength={50} />
      <TextField name="outdoorAreaSqm" label={own.labels.outdoorAreaSqm} type="number" min={0} step="0.01" defaultValue={extras.outdoorAreaSqm} />

      <h3 className="s-h2 mt-2 sm:col-span-2">{own.payment}</h3>
      <TextField name="downPayment" label={t.downPayment} type="number" min={0} step="0.01" defaultValue={unit?.downPayment ?? ''} />
      <TextField name="installmentYears" label={t.unitYears} type="number" min={0} max={30} defaultValue={unit?.installmentYears ?? ''} />
      <SelectField name="paymentFrequency" label={own.labels.paymentFrequency} defaultValue={extras.paymentFrequency} options={unitExtraOptions('paymentFrequency', locale)} />
      <TextField name="deliveryPayment" label={own.inMoney(own.labels.deliveryPayment)} type="number" min={0} step="0.01" defaultValue={extras.deliveryPayment} />
      <TextField name="maintenanceDeposit" label={own.inMoney(own.labels.maintenanceDeposit)} type="number" min={0} step="0.01" defaultValue={extras.maintenanceDeposit} />
      <TextField name="description" label={t.description} defaultValue={unit?.description ?? ''} maxLength={2000} className="sm:col-span-2" />
      <GlassButton type="submit" busy={busy} className="sm:col-span-2">{t.save}</GlassButton>
    </form>
  );
}

import { useQuery } from '@tanstack/react-query';
import { catalog, type Unit, type UnitInput } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useLocalSearchParams } from 'expo-router';
import { InputForm, numberOrNull, optionsOf, textOrNull } from '../developer/InputForm';
import { DEVELOPER_KEY } from '../developer/queries';
import { useLocale } from '../session/locale';
import { QueryView, Screen } from '../ui/Screen';

type Name = keyof UnitInput | 'price';

/** A new unit of a project, or with `id` the details of an existing one. Its price has its own field on the unit. */
export default function UnitFormScreen() {
  const { projectId = '', id } = useLocalSearchParams<{ projectId?: string; id?: string }>();
  const { locale } = useLocale();
  const unit = useQuery({ queryKey: [...DEVELOPER_KEY, 'unit', id], queryFn: () => catalog.unit(id ?? ''), enabled: id !== undefined });
  if (!id) return <Form projectId={projectId} />;
  if (unit.data) return <Form projectId={projectId} unit={unit.data} />;
  return <Screen title={catalogCopy[locale].edit}><QueryView query={unit}>{() => null}</QueryView></Screen>;
}

const initialOf = (unit: Unit): Partial<Record<Name, string>> => ({
  code: unit.code, type: String(unit.type), price: String(unit.price), areaSqm: String(unit.areaSqm), downPayment: unit.downPayment?.toString(),
  commissionPercent: unit.commissionPercent?.toString(), installmentYears: unit.installmentYears?.toString(), bedrooms: unit.bedrooms?.toString(),
  bathrooms: unit.bathrooms?.toString(), floor: unit.floor ?? '', view: unit.view ?? '', finishing: unit.finishing ?? '', description: unit.description ?? '',
});

function Form({ projectId, unit }: { projectId: string; unit?: Unit }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  return (
    <InputForm<Name>
      title={unit ? `${t.edit}: ${unit.code}` : t.newUnit}
      labels={t}
      initial={unit ? initialOf(unit) : {}}
      fields={[
        { name: 'code', label: t.code, code: true, required: true },
        { name: 'type', label: t.type, options: optionsOf(t.unitTypes) },
        ...(unit ? [] : [{ name: 'price' as const, label: t.price, number: true, required: true }]),
        { name: 'areaSqm', label: t.area, number: true, required: true },
        { name: 'downPayment', label: t.downPayment, number: true },
        { name: 'commissionPercent', label: t.unitCommission, number: true },
        { name: 'installmentYears', label: t.unitYears, number: true },
        { name: 'bedrooms', label: t.bedrooms, number: true },
        { name: 'bathrooms', label: t.bathrooms, number: true },
        { name: 'floor', label: t.floor },
        { name: 'view', label: t.view },
        { name: 'finishing', label: t.finishing },
        { name: 'description', label: t.description, multiline: true },
      ]}
      onSave={(values) => {
        const input: UnitInput = {
          code: values.code.trim(), type: Number(values.type), areaSqm: Number(values.areaSqm), bedrooms: numberOrNull(values.bedrooms),
          bathrooms: numberOrNull(values.bathrooms), floor: textOrNull(values.floor), view: textOrNull(values.view), finishing: textOrNull(values.finishing),
          downPayment: numberOrNull(values.downPayment), installmentYears: numberOrNull(values.installmentYears), commissionPercent: numberOrNull(values.commissionPercent),
          description: textOrNull(values.description),
        };
        return unit ? catalog.updateUnit(unit, input) : catalog.createUnit(projectId, input, Number(values.price));
      }}
    />
  );
}

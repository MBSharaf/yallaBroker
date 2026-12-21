import { catalog, type UnitInput } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useLocalSearchParams } from 'expo-router';
import { InputForm, numberOrNull, optionsOf, textOrNull } from '../developer/InputForm';
import { useLocale } from '../session/locale';

type Name = Exclude<keyof UnitInput, 'description'> | 'price';

export default function UnitFormScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  return (
    <InputForm<Name>
      title={t.newUnit}
      labels={t}
      initial={{}}
      fields={[
        { name: 'code', label: t.code, code: true, required: true },
        { name: 'type', label: t.type, options: optionsOf(t.unitTypes) },
        { name: 'price', label: t.price, number: true, required: true },
        { name: 'areaSqm', label: t.area, number: true, required: true },
        { name: 'downPayment', label: t.downPayment, number: true },
        { name: 'bedrooms', label: t.bedrooms, number: true },
        { name: 'bathrooms', label: t.bathrooms, number: true },
        { name: 'floor', label: t.floor },
        { name: 'view', label: t.view },
        { name: 'finishing', label: t.finishing },
      ]}
      onSave={(values) =>
        catalog.createUnit(
          projectId,
          {
            code: values.code.trim(), type: Number(values.type), areaSqm: Number(values.areaSqm), bedrooms: numberOrNull(values.bedrooms),
            bathrooms: numberOrNull(values.bathrooms), floor: textOrNull(values.floor), view: textOrNull(values.view),
            finishing: textOrNull(values.finishing), downPayment: numberOrNull(values.downPayment), description: null,
          },
          Number(values.price),
        )
      }
    />
  );
}

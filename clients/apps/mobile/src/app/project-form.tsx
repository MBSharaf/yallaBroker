import { useQuery } from '@tanstack/react-query';
import { catalog, formatDay, type Locale, type Project, type ProjectInput } from '@yallabroker/core';
import { catalogCopy, marketCopy } from '@yallabroker/core/copy';
import { useLocalSearchParams } from 'expo-router';
import { InputForm, numberOrNull, optionsOf, textOrNull } from '../developer/InputForm';
import { DEVELOPER_KEY } from '../developer/queries';
import { useLocale } from '../session/locale';
import { QueryView, Screen } from '../ui/Screen';

type Name = keyof ProjectInput;

const QUARTERS = 40;

/** The ends of the next ten years' quarters: a typed date is easy to get wrong on a phone. */
function deliveryDates(locale: Locale, current: string | null, none: string) {
  const now = new Date();
  const first = now.getUTCFullYear() * 4 + Math.floor(now.getUTCMonth() / 3);
  const ends = Array.from({ length: QUARTERS }, (_, index) => {
    const quarter = first + index;
    return new Date(Date.UTC(Math.floor(quarter / 4), (quarter % 4) * 3 + 3, 0)).toISOString().slice(0, 10);
  });
  const saved = current?.slice(0, 10);
  const dates = saved && !ends.includes(saved) ? [saved, ...ends] : ends;
  return [{ value: '', label: none }, ...dates.map((value) => ({ value, label: formatDay(value, locale) }))];
}

export default function ProjectFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { locale } = useLocale();
  const project = useQuery({ queryKey: [...DEVELOPER_KEY, 'project', id], queryFn: () => catalog.project(id ?? ''), enabled: id !== undefined });
  if (!id) return <Form />;
  if (project.data) return <Form project={project.data} />;
  return <Screen title={catalogCopy[locale].editProject}><QueryView query={project}>{() => null}</QueryView></Screen>;
}

function Form({ project }: { project?: Project }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  return (
    <InputForm<Name>
      title={project ? t.editProject : t.newProject}
      labels={t}
      initial={
        project
          ? {
              name: project.name, type: String(project.type), city: project.city, district: project.district,
              description: project.description ?? '', facilities: project.facilities ?? '',
              deliveryDate: project.deliveryDate?.slice(0, 10) ?? '',
              downPaymentPercent: project.downPaymentPercent?.toString(), installmentYears: project.installmentYears?.toString(),
            }
          : {}
      }
      fields={[
        { name: 'name', label: t.name, required: true },
        { name: 'type', label: t.type, options: optionsOf(t.projectTypes) },
        { name: 'city', label: t.city, required: true },
        { name: 'district', label: t.district, required: true },
        { name: 'downPaymentPercent', label: t.downPercent, number: true },
        { name: 'installmentYears', label: t.years, number: true },
        { name: 'deliveryDate', label: marketCopy[locale].delivery, options: deliveryDates(locale, project?.deliveryDate ?? null, marketCopy[locale].noDate), list: true },
        { name: 'facilities', label: t.facilities, multiline: true },
        { name: 'description', label: t.description, multiline: true },
      ]}
      onSave={(values) => {
        const input: ProjectInput = {
          name: values.name.trim(), type: Number(values.type), city: values.city.trim(), district: values.district.trim(),
          description: textOrNull(values.description), facilities: textOrNull(values.facilities), deliveryDate: textOrNull(values.deliveryDate),
          downPaymentPercent: numberOrNull(values.downPaymentPercent), installmentYears: numberOrNull(values.installmentYears),
        };
        return project ? catalog.updateProject(project.id, input, project.rowVersion) : catalog.createProject(input);
      }}
    />
  );
}

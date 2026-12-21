import { useQuery } from '@tanstack/react-query';
import { catalog, type Project, type ProjectInput } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useLocalSearchParams } from 'expo-router';
import { InputForm, numberOrNull, optionsOf, textOrNull } from '../developer/InputForm';
import { DEVELOPER_KEY } from '../developer/queries';
import { useLocale } from '../session/locale';
import { QueryView, Screen } from '../ui/Screen';

/** The delivery date is set on the web: a typed date is easy to get wrong on a phone. */
type Name = Exclude<keyof ProjectInput, 'deliveryDate'>;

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
        { name: 'facilities', label: t.facilities },
        { name: 'description', label: t.description },
      ]}
      onSave={(values) => {
        const input: ProjectInput = {
          name: values.name.trim(), type: Number(values.type), city: values.city.trim(), district: values.district.trim(),
          description: textOrNull(values.description), facilities: textOrNull(values.facilities), deliveryDate: project?.deliveryDate ?? null,
          downPaymentPercent: numberOrNull(values.downPaymentPercent), installmentYears: numberOrNull(values.installmentYears),
        };
        return project ? catalog.updateProject(project.id, input, project.rowVersion) : catalog.createProject(input);
      }}
    />
  );
}

import { catalog, type Project, type ProjectInput } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { useAction } from '../session/useAction';
import { numberOrNull, optionsOf, textOrNull } from './formValues';
import { DEVELOPER_KEY } from './queries';

type Field = keyof ProjectInput;

interface ProjectDialogProps {
  project?: Project;
  onClose: () => void;
  onSaved?: (project: Project) => void;
}

export function ProjectDialog({ project, onClose, onSaved }: ProjectDialogProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const save = useAction(
    (input: ProjectInput) =>
      project ? catalog.updateProject(project.id, input, project.rowVersion) : catalog.createProject(input),
    {
      done: t.saved,
      refresh: [DEVELOPER_KEY],
      onDone: (saved) => {
        onClose();
        onSaved?.(saved);
      },
    },
  );

  return (
    <Modal open size="wide" onClose={onClose} closeLabel={t.close} title={project ? t.editProject : t.newProject}>
      <form
        className="grid gap-5 sm:grid-cols-2"
        onSubmit={onFields<Field>((fields) =>
          save.run({
            name: fields.name,
            type: Number(fields.type),
            city: fields.city,
            district: fields.district,
            description: textOrNull(fields.description),
            facilities: textOrNull(fields.facilities),
            deliveryDate: textOrNull(fields.deliveryDate),
            downPaymentPercent: numberOrNull(fields.downPaymentPercent),
            installmentYears: numberOrNull(fields.installmentYears),
          }),
        )}
      >
        {save.error && <div className="sm:col-span-2"><Notice tone="danger">{save.error}</Notice></div>}
        <TextField name="name" label={t.name} defaultValue={project?.name} maxLength={200} required />
        <SelectField name="type" label={t.type} defaultValue={String(project?.type ?? 1)} options={optionsOf(t.projectTypes)} />
        <TextField name="city" label={t.city} defaultValue={project?.city} maxLength={100} required />
        <TextField name="district" label={t.district} defaultValue={project?.district} maxLength={100} required />
        <TextField name="downPaymentPercent" label={t.downPercent} type="number" min={0} max={100} step="0.01" defaultValue={project?.downPaymentPercent ?? ''} />
        <TextField name="installmentYears" label={t.years} type="number" min={0} max={30} defaultValue={project?.installmentYears ?? ''} />
        <TextField name="deliveryDate" label={t.delivery} type="date" defaultValue={project?.deliveryDate ?? ''} />
        <TextField name="facilities" label={t.facilities} defaultValue={project?.facilities ?? ''} maxLength={1000} />
        <TextField name="description" label={t.description} defaultValue={project?.description ?? ''} maxLength={4000} className="sm:col-span-2" />
        <GlassButton type="submit" disabled={save.busy} className="sm:col-span-2">{t.save}</GlassButton>
      </form>
    </Modal>
  );
}

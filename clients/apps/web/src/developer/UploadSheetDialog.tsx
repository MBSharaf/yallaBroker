import type { Project } from '@yallabroker/core';
import { GlassButton, Modal, SelectField, useLocale } from '@yallabroker/ui';
import { catalogCopy } from '@yallabroker/core/copy';
import { useNavigate } from 'react-router';
import { onFields } from '../account/onFields';
import { listingCopy } from './listingCopy';

const NEW = 'new';

interface UploadSheetDialogProps {
  projects: Project[];
  /** Left out for someone who may not create projects. */
  onNewProject?: () => void;
  onClose: () => void;
}

/** The first step of a sheet: which project its units belong to. */
export function UploadSheetDialog({ projects, onNewProject, onClose }: UploadSheetDialogProps) {
  const { locale } = useLocale();
  const t = listingCopy[locale];
  const navigate = useNavigate();
  const options = projects.map((project) => ({ value: project.id, label: project.name }));
  return (
    <Modal open onClose={onClose} closeLabel={catalogCopy[locale].close} title={t.upload} description={t.uploadText}>
      <form
        className="flex flex-col gap-5"
        onSubmit={onFields<'project'>(({ project }) => {
          if (project === NEW) onNewProject?.();
          else void navigate(`/portal/projects/${project}/import`);
        })}
      >
        <SelectField name="project" label={t.project} options={onNewProject ? [...options, { value: NEW, label: t.newProject }] : options} />
        <GlassButton type="submit">{t.next}</GlassButton>
      </form>
    </Modal>
  );
}

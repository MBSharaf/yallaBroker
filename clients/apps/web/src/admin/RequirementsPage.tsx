import { useQuery } from '@tanstack/react-query';
import {
  admin,
  CompanyType,
  type DocumentRequirement,
  formatNames,
  megabytes,
} from '@yallabroker/core';
import { CheckboxField, GlassButton, GlassCard, Modal, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { adminCopy } from '@yallabroker/core/copy';

const MEGABYTE = 1_048_576;

export function RequirementsPage() {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const [editing, setEditing] = useState<DocumentRequirement>();
  const requirements = useQuery({ queryKey: ['requirements'], queryFn: admin.requirements });

  return (
    <QueryView query={requirements}>
      {(items) => (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          {[CompanyType.Developer, CompanyType.Brokerage].map((type) => (
            <GlassCard key={type}>
              <h2 className="text-lg font-semibold">{t.type[type]}</h2>
              <ul className="mt-3 flex flex-col divide-y divide-ink/10">
                {items
                  .filter((item) => item.companyType === type)
                  .map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center gap-3 py-4 text-sm">
                      <div className="me-auto">
                        <p className="font-semibold">
                          {locale === 'ar' ? item.displayNameAr : item.displayNameEn}
                        </p>
                        <p className="text-ink-soft">
                          <bdi dir="ltr">
                            {formatNames(item.allowedMimeTypes)} · {megabytes(item.maxFileSizeBytes)} MB
                          </bdi>
                        </p>
                      </div>
                      <StatusPill tone={!item.isActive ? 'neutral' : item.isRequired ? 'success' : 'gold'}>
                        {!item.isActive
                          ? t.requirements.hidden
                          : item.isRequired
                            ? t.requirements.required
                            : t.requirements.optional}
                      </StatusPill>
                      <GlassButton variant="glass" size="sm" onClick={() => setEditing(item)}>
                        {t.requirements.edit}
                      </GlassButton>
                    </li>
                  ))}
              </ul>
            </GlassCard>
          ))}
          {editing && <RequirementDialog requirement={editing} onClose={() => setEditing(undefined)} />}
        </div>
      )}
    </QueryView>
  );
}

interface RequirementDialogProps {
  requirement: DocumentRequirement;
  onClose: () => void;
}

function RequirementDialog({ requirement, onClose }: RequirementDialogProps) {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const save = useAction(admin.saveRequirement, {
    done: t.requirements.saved,
    refresh: [['requirements']],
    onDone: onClose,
  });
  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={t.requirements.title}>
      <form
        className="flex flex-col gap-5"
        onSubmit={onFields<'nameAr' | 'nameEn' | 'size' | 'required' | 'active'>((values) =>
          save.run({
            ...requirement,
            displayNameAr: values.nameAr,
            displayNameEn: values.nameEn,
            maxFileSizeBytes: Number(values.size) * MEGABYTE,
            isRequired: values.required === 'on',
            isActive: values.active === 'on',
          }),
        )}
      >
        {save.error && <Notice tone="danger">{save.error}</Notice>}
        <TextField name="nameAr" dir="rtl" label={t.requirements.nameAr} defaultValue={requirement.displayNameAr} maxLength={200} required />
        <TextField name="nameEn" dir="ltr" label={t.requirements.nameEn} defaultValue={requirement.displayNameEn} maxLength={200} required />
        <TextField name="size" type="number" dir="ltr" label={t.requirements.maxSize} defaultValue={megabytes(requirement.maxFileSizeBytes)} min={1} max={25} required />
        <div>
          <CheckboxField name="required" label={t.requirements.required} defaultChecked={requirement.isRequired} />
          <CheckboxField name="active" label={t.requirements.active} defaultChecked={requirement.isActive} />
        </div>
        <GlassButton type="submit" disabled={save.busy}>
          {t.requirements.save}
        </GlassButton>
      </form>
    </Modal>
  );
}

import {
  type ApplicationStatus,
  checkFile,
  type DocumentRequirement,
  formatNames,
  megabytes,
  onboarding,
  toUploadFile,
} from '@yallabroker/core';
import { FileDrop, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { onboardingCopy } from '@yallabroker/core/copy';
import { useAction } from '../session/useAction';
import { applicationCopy } from '@yallabroker/core/copy';

interface DocumentsCardProps {
  application: ApplicationStatus;
  editable: boolean;
}

export function DocumentsCard({ application, editable }: DocumentsCardProps) {
  const { locale } = useLocale();
  const t = applicationCopy[locale];
  return (
    <GlassCard className="sm:p-8">
      <h2 className="text-lg font-semibold">{t.documents}</h2>
      <ul className="mt-5 grid gap-5 sm:grid-cols-2">
        {application.requirements.map((requirement) => (
          <DocumentItem
            key={requirement.documentCode}
            application={application}
            requirement={requirement}
            editable={editable}
          />
        ))}
      </ul>
    </GlassCard>
  );
}

interface DocumentItemProps extends DocumentsCardProps {
  requirement: DocumentRequirement;
}

function DocumentItem({ application, requirement, editable }: DocumentItemProps) {
  const { locale } = useLocale();
  const t = applicationCopy[locale];
  const form = onboardingCopy[locale];
  const [fileError, setFileError] = useState<string>();
  const upload = useAction(
    (file: File) =>
      onboarding.uploadDocument(
        application.companyId,
        requirement.documentCode,
        toUploadFile(file),
      ),
    { done: t.sent, refresh: [['application']] },
  );

  // Newest first, so this is the version the reviewer will see.
  const current = application.uploadedDocuments.find(
    (document) => document.documentCode === requirement.documentCode,
  );
  const name = locale === 'ar' ? requirement.displayNameAr : requirement.displayNameEn;

  return (
    <li className="flex flex-col gap-2">
      {editable ? (
        <FileDrop
          label={name}
          hint={
            upload.busy
              ? form.activation.status.uploading
              : form.upTo(
                  formatNames(requirement.allowedMimeTypes),
                  megabytes(requirement.maxFileSizeBytes),
                )
          }
          accept={requirement.allowedMimeTypes}
          fileName={current?.originalFileName}
          error={fileError ?? upload.error}
          labels={{ prompt: form.upload, replace: form.replace }}
          onSelect={(file) => {
            const { error } = checkFile(file, requirement);
            setFileError(error && form.documentErrors[error]);
            if (!error) upload.run(file);
          }}
        />
      ) : (
        <div className="flex-1 rounded-panel border border-ink/15 bg-white p-4">
          <p className="text-sm font-semibold">{name}</p>
          <p className="mt-2 truncate text-sm text-ink-soft">
            <bdi>{current?.originalFileName}</bdi>
          </p>
        </div>
      )}
      <span>
        {current ? (
          <StatusPill tone="success">{t.received}</StatusPill>
        ) : (
          <StatusPill tone={requirement.isRequired ? 'gold' : 'neutral'}>
            {requirement.isRequired ? t.missing : t.optional}
          </StatusPill>
        )}
      </span>
    </li>
  );
}

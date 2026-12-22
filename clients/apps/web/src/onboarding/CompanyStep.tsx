import type { UseQueryResult } from '@tanstack/react-query';
import { FileDrop, GlassButton, GlassSwitch, useLocale } from '@yallabroker/ui';
import { useWatch } from 'react-hook-form';
import {
  checkFile,
  type DocumentRequirement,
  formatNames,
  GOEIC_DOCUMENT,
  megabytes,
  type SelectedDocument,
  type SelectedDocuments,
} from '@yallabroker/core';
import type { OnboardingCopy } from '@yallabroker/core/copy';
import { FormField, type ApplicationFormApi } from './FormField';

interface CompanyStepProps {
  copy: OnboardingCopy;
  form: ApplicationFormApi;
  requirements: UseQueryResult<DocumentRequirement[]>;
  goeicRequired: boolean;
  documents: SelectedDocuments;
  onDocument: (code: string, selected: SelectedDocument) => void;
}

export function CompanyStep({
  copy,
  form,
  requirements,
  goeicRequired,
  documents,
  onDocument,
}: CompanyStepProps) {
  const { locale } = useLocale();
  const hasGoeic = useWatch({ control: form.control, name: 'hasGoeic' });
  const goeicIncluded = goeicRequired || hasGoeic;
  const field = { copy, form };

  const renderDocument = (requirement: DocumentRequirement) => {
    const selected = documents[requirement.documentCode];
    const name = locale === 'ar' ? requirement.displayNameAr : requirement.displayNameEn;
    return (
      <FileDrop
        key={requirement.documentCode}
        label={requirement.isRequired ? name : `${name} (${copy.optional})`}
        hint={copy.upTo(
          formatNames(requirement.allowedMimeTypes),
          megabytes(requirement.maxFileSizeBytes),
        )}
        accept={requirement.allowedMimeTypes}
        fileName={selected?.file?.name}
        error={selected?.error && copy.documentErrors[selected.error]}
        labels={{ prompt: copy.upload, replace: copy.replace }}
        onSelect={(file) => onDocument(requirement.documentCode, checkFile(file, requirement))}
      />
    );
  };

  const goeicDocument = requirements.data?.find((item) => item.documentCode === GOEIC_DOCUMENT);

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField {...field} name="legalName" autoComplete="organization" />
        <FormField {...field} name="commercialRegisterNo" dir="ltr" autoComplete="off" />
        <FormField {...field} name="taxCardNo" dir="ltr" autoComplete="off" />
        <FormField
          {...field}
          name="phoneNumber"
          type="tel"
          dir="ltr"
          autoComplete="tel"
          placeholder="+20 100 000 0000"
        />
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">{copy.documents}</h2>
        {requirements.isPending && (
          <div role="status" className="grid gap-5 sm:grid-cols-2">
            <span className="sr-only">{copy.documentsLoading}</span>
            <span className="h-28 animate-pulse rounded-panel bg-ink/5 motion-reduce:animate-none" />
            <span className="h-28 animate-pulse rounded-panel bg-ink/5 motion-reduce:animate-none" />
          </div>
        )}
        {requirements.isError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-panel bg-danger-bg p-4 text-sm font-semibold text-danger"
          >
            {copy.documentsFailed}
            <GlassButton variant="glass" size="sm" onClick={() => void requirements.refetch()}>
              {copy.retry}
            </GlassButton>
          </div>
        )}
        {requirements.data && (
          <div className="grid gap-5 sm:grid-cols-2">
            {requirements.data
              .filter((item) => item.documentCode !== GOEIC_DOCUMENT)
              .map(renderDocument)}
          </div>
        )}
      </section>

      <section className="rounded-panel border border-ink/15 bg-ink/[0.02] p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 id="goeic-label" className="text-sm font-semibold">
              {copy.goeic}
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              {goeicRequired ? copy.goeicRequired : copy.goeicOptional}
            </p>
          </div>
          <GlassSwitch
            aria-labelledby="goeic-label"
            checked={goeicIncluded}
            disabled={goeicRequired}
            onCheckedChange={(checked) => form.setValue('hasGoeic', checked)}
          />
        </div>
        {goeicIncluded && (
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <FormField {...field} name="goeicRegistryNo" dir="ltr" autoComplete="off" />
            {goeicDocument && renderDocument(goeicDocument)}
          </div>
        )}
      </section>
    </>
  );
}

import { formatDay, megabytes, resolveUrl, type CompanyDetail } from '@yallabroker/core';
import { adminCopy } from '@yallabroker/core/copy';
import { buttonClass, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { FileText } from '@yallabroker/ui/icons';
import { useState } from 'react';

interface CompanyDocumentsCardProps {
  company: CompanyDetail;
}

/** The list of papers over a look at the chosen one. */
export function CompanyDocumentsCard({ company }: CompanyDocumentsCardProps) {
  const { locale } = useLocale();
  const t = adminCopy[locale].detail;
  const papers = company.requirements.map((requirement) => ({
    requirement,
    name: locale === 'ar' ? requirement.displayNameAr : requirement.displayNameEn,
    // Newest first, so this is the version to review.
    document: company.documents.find((item) => item.documentCode === requirement.documentCode),
  }));
  const [chosen, setChosen] = useState<string>();
  const shown = papers.find((paper) => paper.requirement.documentCode === chosen && paper.document) ?? papers.find((paper) => paper.document);
  const url = shown?.document?.signedDownloadUrl ? resolveUrl(shown.document.signedDownloadUrl) : undefined;

  return (
    <GlassCard className="self-start">
      <h3 className="s-h2 mb-3">{t.documents}</h3>
      <div className="s-list">
        {papers.map(({ requirement, name, document }) => (
          <button
            key={requirement.documentCode}
            type="button"
            disabled={!document}
            aria-current={shown?.requirement.documentCode === requirement.documentCode ? 'true' : undefined}
            onClick={() => setChosen(requirement.documentCode)}
            className="disabled:cursor-default"
          >
            <FileText aria-hidden className="size-5 text-ink-soft" />
            <span className="min-w-0 flex-1 font-medium">
              {name}
              {document && <small className="truncate"><bdi>{document.originalFileName}</bdi></small>}
            </span>
            {!document && (
              <StatusPill tone={requirement.isRequired ? 'danger' : 'neutral'}>{requirement.isRequired ? t.missing : t.optional}</StatusPill>
            )}
          </button>
        ))}
      </div>
      {shown?.document && url && (
        <figure className="mt-4 rounded-panel bg-surface-muted p-3">
          {shown.document.contentType.startsWith('image/') ? (
            <img src={url} alt={shown.name} className="mx-auto max-h-[28rem] rounded-xl object-contain" />
          ) : (
            <div className="grid place-items-center gap-2 py-14 text-ink-soft"><FileText aria-hidden className="size-12" /></div>
          )}
          <figcaption className="mt-3 flex flex-wrap items-center gap-3">
            <span className="s-sub min-w-0 flex-1">
              {formatDay(shown.document.uploadedAtUtc, locale)} · <bdi dir="ltr">{shown.document.fileSizeBytes < 1_000_000 ? `${Math.ceil(shown.document.fileSizeBytes / 1_000)} KB` : `${megabytes(shown.document.fileSizeBytes)} MB`}</bdi>
            </span>
            <a href={url} target="_blank" rel="noreferrer" aria-label={`${t.open}: ${shown.name}`} className={buttonClass({ variant: 'glass', size: 'sm' })}>
              {t.open}
            </a>
          </figcaption>
        </figure>
      )}
    </GlassCard>
  );
}

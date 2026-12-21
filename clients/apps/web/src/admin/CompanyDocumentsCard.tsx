import { resolveUrl, type CompanyDetail } from '@yallabroker/core';
import { adminCopy } from '@yallabroker/core/copy';
import { buttonClass, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { FileText } from 'lucide-react';

interface CompanyDocumentsCardProps {
  company: CompanyDetail;
}

export function CompanyDocumentsCard({ company }: CompanyDocumentsCardProps) {
  const { locale } = useLocale();
  const t = adminCopy[locale].detail;

  return (
    <GlassCard>
      <h3 className="font-bold">{t.documents}</h3>
      <ul className="mt-3 flex flex-col divide-y divide-ink/10">
        {company.requirements.map((requirement) => {
          // Newest first, so this is the version to review.
          const document = company.documents.find(
            (item) => item.documentCode === requirement.documentCode,
          );
          const name = locale === 'ar' ? requirement.displayNameAr : requirement.displayNameEn;
          return (
            <li key={requirement.documentCode} className="flex flex-wrap items-center gap-3 py-4">
              <FileText aria-hidden className="size-5 text-ink-soft" strokeWidth={1.75} />
              <div className="me-auto min-w-0 text-sm">
                <p className="font-semibold">{name}</p>
                {document && (
                  <p className="truncate text-ink-soft">
                    <bdi>{document.originalFileName}</bdi>
                  </p>
                )}
              </div>
              {document?.signedDownloadUrl ? (
                <a
                  href={resolveUrl(document.signedDownloadUrl)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${t.open}: ${name}`}
                  className={buttonClass({ variant: 'glass', size: 'sm' })}
                >
                  {t.open}
                </a>
              ) : (
                <StatusPill tone={requirement.isRequired ? 'danger' : 'neutral'}>
                  {requirement.isRequired ? t.missing : t.optional}
                </StatusPill>
              )}
            </li>
          );
        })}
      </ul>
    </GlassCard>
  );
}

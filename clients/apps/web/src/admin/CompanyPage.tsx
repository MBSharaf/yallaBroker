import { useQuery } from '@tanstack/react-query';
import { admin, CompanyStatus, CompanyType, formatDate, resolveUrl, type CompanyDetail } from '@yallabroker/core';
import { buttonClass, GlassButton, GlassCard, GlassSwitch, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { FileText } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { adminCopy, STATUS_TONE } from '@yallabroker/core/copy';
import { ReasonDialog } from './ReasonDialog';

const FIELDS = [
  'legalName',
  'commercialRegisterNo',
  'taxCardNo',
  'goeicRegistryNo',
  'officialEmail',
  'phoneNumber',
  'address',
  'contactPersonName',
] as const;

export function CompanyPage() {
  const { companyId = '' } = useParams();
  const company = useQuery({
    queryKey: ['company', companyId],
    queryFn: () => admin.company(companyId),
    // The document links expire after 10 minutes.
    refetchInterval: 8 * 60_000,
  });
  return <QueryView query={company}>{(data) => <CompanyFile company={data} />}</QueryView>;
}

function CompanyFile({ company }: { company: CompanyDetail }) {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const reason = company.rejectionReason ?? company.suspensionReason;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-6">
        <GlassCard>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-extrabold">{company.name}</h2>
            <StatusPill>{t.type[company.companyType]}</StatusPill>
            <StatusPill tone={STATUS_TONE[company.status]}>{t.status[company.status]}</StatusPill>
            {company.isPlatformVip && <StatusPill tone="gold">VIP</StatusPill>}
          </div>
          <p className="mt-1 text-sm text-ink-soft">
            {t.submitted}: {formatDate(company.createdAtUtc, locale)}
          </p>
          {reason && (
            <div className="mt-4">
              <Notice tone="danger">
                {t.detail.reason}: {reason}
              </Notice>
            </div>
          )}
          <h3 className="mt-6 mb-4 font-bold">{t.detail.details}</h3>
          <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field}>
                <dt className="text-ink-soft">{t.detail.fields[field]}</dt>
                <dd className="mt-0.5 font-semibold break-words">
                  <bdi>{company[field] ?? '–'}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        </GlassCard>
        <DocumentsCard company={company} />
      </div>
      <DecisionCard company={company} />
    </div>
  );
}

function DocumentsCard({ company }: { company: CompanyDetail }) {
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

function DecisionCard({ company }: { company: CompanyDetail }) {
  const { locale } = useLocale();
  const t = adminCopy[locale].detail;
  const { can } = usePermissions();
  const [dialog, setDialog] = useState<'reject' | 'suspend'>();
  const { id, status } = company;

  const act = useAction((action: () => Promise<void>) => action(), {
    done: t.done,
    refresh: [['company', id], ['companies']],
    onDone: () => setDialog(undefined),
  });
  const open = status === CompanyStatus.Pending || status === CompanyStatus.UnderReview;
  const incomplete = company.missingRequiredDocumentCodes.length > 0;

  return (
    <GlassCard className="flex flex-col gap-4">
      <h3 className="font-bold">{t.decision}</h3>
      {act.error && !dialog && <Notice tone="danger">{act.error}</Notice>}

      {status === CompanyStatus.Pending && can('platform.companies.verify') && (
        <GlassButton variant="glass" disabled={act.busy} onClick={() => act.run(() => admin.startReview(id))}>
          {t.startReview}
        </GlassButton>
      )}
      {open && can('platform.companies.approve') && (
        <>
          <GlassButton disabled={act.busy || incomplete} onClick={() => act.run(() => admin.approve(id))}>
            {t.approve}
          </GlassButton>
          {incomplete && <p className="text-sm text-ink-soft">{t.approveHint}</p>}
        </>
      )}
      {open && can('platform.companies.reject') && (
        <GlassButton variant="glass" className="text-danger" onClick={() => setDialog('reject')}>
          {t.reject}
        </GlassButton>
      )}
      {status === CompanyStatus.Approved && can('platform.companies.suspend') && (
        <GlassButton variant="glass" className="text-danger" onClick={() => setDialog('suspend')}>
          {t.suspend}
        </GlassButton>
      )}
      {status === CompanyStatus.Suspended && can('platform.companies.suspend') && (
        <GlassButton disabled={act.busy} onClick={() => act.run(() => admin.reactivate(id))}>
          {t.reactivate}
        </GlassButton>
      )}

      {company.companyType === CompanyType.Brokerage && can('platform.companies.vip_badge.manage') && (
        <div className="flex items-center justify-between gap-4 border-t border-ink/10 pt-4">
          <div>
            <p id="vip-label" className="text-sm font-semibold">
              {t.vip}
            </p>
            <p className="mt-1 text-xs text-ink-soft">{t.vipText}</p>
          </div>
          <GlassSwitch
            aria-labelledby="vip-label"
            checked={company.isPlatformVip}
            disabled={act.busy}
            onCheckedChange={(checked) => act.run(() => admin.setVip(id, checked))}
          />
        </div>
      )}

      {dialog && (
        <ReasonDialog
          kind={dialog}
          busy={act.busy}
          error={act.error}
          onClose={() => {
            setDialog(undefined);
            act.reset();
          }}
          onConfirm={(reason, allowResubmission) =>
            act.run(() =>
              dialog === 'reject'
                ? admin.reject(id, reason, allowResubmission)
                : admin.suspend(id, reason),
            )
          }
        />
      )}
    </GlassCard>
  );
}

import { useQuery } from '@tanstack/react-query';
import { admin, formatDate, type CompanyDetail } from '@yallabroker/core';
import { adminCopy, STATUS_TONE } from '@yallabroker/core/copy';
import { GlassCard, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { useParams } from 'react-router';
import { QueryView } from '../session/QueryView';
import { CompanyDecisionCard } from './CompanyDecisionCard';
import { CompanyDocumentsCard } from './CompanyDocumentsCard';

const COMPANY_FIELDS = [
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
            {COMPANY_FIELDS.map((field) => (
              <div key={field}>
                <dt className="text-ink-soft">{t.detail.fields[field]}</dt>
                <dd className="mt-0.5 font-semibold break-words">
                  <bdi>{company[field] ?? '–'}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        </GlassCard>
        <CompanyDocumentsCard company={company} />
      </div>
      <CompanyDecisionCard company={company} />
    </div>
  );
}

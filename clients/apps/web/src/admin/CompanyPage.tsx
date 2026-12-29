import { useQuery } from '@tanstack/react-query';
import { admin, CompanyStatus, formatDate, type CompanyDetail } from '@yallabroker/core';
import { adminCopy, STATUS_TONE } from '@yallabroker/core/copy';
import { Avatar, GlassCard, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { useParams } from 'react-router';
import { QueryView } from '../session/QueryView';
import { CompanyBillingCard } from './CompanyBillingCard';
import { CompanyDecisionCard } from './CompanyDecisionCard';
import { CompanyDocumentsCard } from './CompanyDocumentsCard';
import { CompanyNotesCard, CompanyUsersCard } from './CompanyPeople';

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
  return <CompanyReview key={companyId} companyId={companyId} />;
}

export function CompanyReview({ companyId }: { companyId: string }) {
  const company = useQuery({
    queryKey: ['company', companyId],
    queryFn: () => admin.company(companyId),
    // The document links expire after 10 minutes.
    refetchInterval: 8 * 60_000,
  });
  return <QueryView query={company} shape="page">{(data) => <CompanyFile company={data} />}</QueryView>;
}

function CompanyFile({ company }: { company: CompanyDetail }) {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const reason = company.rejectionReason ?? company.suspensionReason;

  return (
    <div className="s-row">
      <GlassCard>
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={company.name} large />
          <div className="min-w-0 flex-1">
            <h2 className="s-h2 text-xl wrap-anywhere"><bdi>{company.name}</bdi></h2>
            <p className="s-sub">{t.submitted}: {formatDate(company.createdAtUtc, locale)}</p>
          </div>
          <div className="s-chips">
            <StatusPill>{t.type[company.companyType]}</StatusPill>
            <StatusPill tone={STATUS_TONE[company.status]}>{t.status[company.status]}</StatusPill>
            {company.isPlatformVip && <StatusPill tone="vip">VIP</StatusPill>}
          </div>
        </div>
        {reason && <div className="mt-4"><Notice tone="danger">{t.detail.reason}: {reason}</Notice></div>}
      </GlassCard>
      <div className="s-row s-g53">
        <div className="s-stack">
          <CompanyDocumentsCard company={company} />
          {company.status !== CompanyStatus.Pending && <CompanyBillingCard company={company} />}
          <CompanyUsersCard companyId={company.id} />
        </div>
        <div className="s-stack">
          <CompanyDecisionCard company={company} />
          <CompanyNotesCard companyId={company.id} />
          <GlassCard>
            <h3 className="s-h2 mb-3">{t.detail.details}</h3>
            <dl className="grid gap-3 text-sm">
              {COMPANY_FIELDS.map((field) => (
                <div key={field}>
                  <dt className="s-sub">{t.detail.fields[field]}</dt>
                  <dd className="font-medium wrap-anywhere"><bdi>{company[field] ?? '–'}</bdi></dd>
                </div>
              ))}
            </dl>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}

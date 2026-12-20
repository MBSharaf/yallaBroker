import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CompanyStatus, onboarding, type ApplicationStatus } from '@yallabroker/core';
import { GlassCard, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { useEffect } from 'react';
import { brand } from '../brand';
import { QueryView } from '../session/QueryView';
import { currentUserQuery } from '../session/session';
import { applicationCopy } from '@yallabroker/core/copy';
import { DocumentsCard } from './DocumentsCard';
import { ResubmitForm } from './ResubmitForm';

const POLL_MS = 30_000;

export function ApplicationPage() {
  const { locale } = useLocale();
  const t = applicationCopy[locale];
  const queryClient = useQueryClient();
  const application = useQuery({
    queryKey: ['application'],
    queryFn: onboarding.status,
    refetchInterval: POLL_MS,
  });

  // Once approved, reloading the user moves them to the workspace.
  const approved = application.data?.status === CompanyStatus.Approved;
  useEffect(() => {
    if (approved) void queryClient.invalidateQueries(currentUserQuery);
  }, [approved, queryClient]);

  return (
    <>
      <title>{`${t.pageTitle} · ${brand[locale].name}`}</title>
      <QueryView query={application}>{(data) => <Application application={data} />}</QueryView>
    </>
  );
}

function Application({ application }: { application: ApplicationStatus }) {
  const { locale } = useLocale();
  const t = applicationCopy[locale];
  const { status, missingRequiredDocumentCodes, rejectionReason, allowResubmission } = application;
  const rejected = status === CompanyStatus.Rejected;
  const incomplete = status === CompanyStatus.Pending && missingRequiredDocumentCodes.length > 0;
  const copy = t.status[status];
  if (!copy) return null;

  return (
    <div className="flex flex-col gap-6">
      <GlassCard className="sm:p-8">
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill tone={rejected ? 'danger' : incomplete ? 'gold' : 'success'} dot>
            {copy.label}
          </StatusPill>
          <span className="text-sm text-ink-soft">{application.companyName}</span>
        </div>
        <h1 className="mt-4 text-3xl font-extrabold">{incomplete ? t.missingTitle : copy.title}</h1>
        <p className="mt-2 max-w-prose text-ink-soft">{incomplete ? t.missingText : copy.text}</p>
        {rejected && (
          <div className="mt-5">
            <Notice tone="danger">
              {t.reason}: {rejectionReason}
            </Notice>
            {!allowResubmission && <p className="mt-4 text-sm text-ink-soft">{t.final}</p>}
          </div>
        )}
      </GlassCard>

      <DocumentsCard
        application={application}
        editable={status === CompanyStatus.Pending || (rejected && allowResubmission)}
      />
      {rejected && allowResubmission && <ResubmitForm application={application} />}
    </div>
  );
}

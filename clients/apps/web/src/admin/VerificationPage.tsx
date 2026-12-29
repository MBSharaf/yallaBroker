import { useQuery } from '@tanstack/react-query';
import { admin, CompanyStatus, formatAgo } from '@yallabroker/core';
import { adminCopy, STATUS_TONE } from '@yallabroker/core/copy';
import { Avatar, EmptyState, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { ShieldCheck } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { QueryView } from '../session/QueryView';
import { CompanyReview } from './CompanyPage';
import { revealDetail } from '../session/revealDetail';

const waiting = async () => {
  const pages = await Promise.all(
    [CompanyStatus.UnderReview, CompanyStatus.Pending].map((status) => admin.companies({ status, page: 1 })),
  );
  // Whoever has waited longest is first.
  return pages.flatMap((page) => page.items).sort((a, b) => a.createdAtUtc.localeCompare(b.createdAtUtc));
};

/** New companies on the side, and the papers of the chosen one beside them. */
export function VerificationPage() {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const [chosen, setChosen] = useState<string>();
  const queue = useQuery({ queryKey: ['companies', 'waiting'], queryFn: waiting });

  return (
    <QueryView query={queue} shape="table">
      {(items) => {
        const current = items.find((company) => company.id === chosen) ?? items[0];
        return !current ? (
          <EmptyState title={t.empty} icon={<ShieldCheck className="size-7" />} />
        ) : (
          <div className="s-row s-rail">
            <GlassCard className="p-3!">
              <h2 className="s-h2 px-2 pt-1 pb-2">{t.queue}</h2>
              <div className="s-list">
                {items.map((company) => (
                  <button
                    key={company.id}
                    type="button"
                    aria-current={company.id === current.id ? 'true' : undefined}
                    onClick={() => {
                      setChosen(company.id);
                      revealDetail();
                    }}
                  >
                    <Avatar name={company.name} />
                    <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                      <bdi>{company.name}</bdi>
                      <small>{t.type[company.companyType]} · {formatAgo(company.createdAtUtc, locale)}</small>
                    </span>
                    <StatusPill tone={STATUS_TONE[company.status]}>{t.status[company.status]}</StatusPill>
                  </button>
                ))}
              </div>
            </GlassCard>
            <div id="detail" className="min-w-0 scroll-mt-20">
              <CompanyReview key={current.id} companyId={current.id} />
            </div>
          </div>
        );
      }}
    </QueryView>
  );
}

import { useQuery } from '@tanstack/react-query';
import { admin, formatAgo, type CompanyFilter } from '@yallabroker/core';
import { buttonClass, DataTable, GlassButton, StatusPill, useLocale } from '@yallabroker/ui';
import { Link } from 'react-router';
import { QueryView } from '../session/QueryView';
import { adminCopy, STATUS_TONE } from '@yallabroker/core/copy';

interface CompanyTableProps {
  label: string;
  filter: CompanyFilter;
  /** Without it the table shows only the first page. */
  onPage?: (page: number) => void;
}

export function CompanyTable({ label, filter, onPage }: CompanyTableProps) {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const companies = useQuery({
    queryKey: ['companies', filter],
    queryFn: () => admin.companies(filter),
    placeholderData: (previous) => previous,
  });

  return (
    <QueryView query={companies} shape="table">
      {({ items, page, pageSize, totalCount, hasNextPage }) =>
        items.length === 0 ? (
          <p className="py-10 text-center text-ink-soft">{t.empty}</p>
        ) : (
          <div className="flex flex-col gap-4">
            <DataTable
              label={label}
              rows={items}
              rowKey={(row) => row.id}
              columns={[
                {
                  key: 'company',
                  header: t.company,
                  cell: (row) => (
                    <>
                      <p className="font-semibold">{row.name}</p>
                      <p className="text-ink-soft">
                        {t.submitted} {formatAgo(row.createdAtUtc, locale)}
                      </p>
                    </>
                  ),
                },
                {
                  key: 'type',
                  header: t.filterType,
                  cell: (row) => (
                    <>
                      <StatusPill>{t.type[row.companyType]}</StatusPill>
                      <p className="mt-1.5 text-xs text-ink-soft">
                        {t.documents(row.uploadedDocumentsCount)}
                      </p>
                    </>
                  ),
                },
                {
                  key: 'register',
                  header: t.registerNo,
                  cell: (row) => <bdi dir="ltr">{row.commercialRegisterNo}</bdi>,
                },
                {
                  key: 'status',
                  header: t.filterStatus,
                  cell: (row) => (
                    <StatusPill tone={STATUS_TONE[row.status]}>{t.status[row.status]}</StatusPill>
                  ),
                },
                {
                  key: 'action',
                  header: t.action,
                  cell: (row) => (
                    <Link
                      to={`/admin/companies/${row.id}`}
                      aria-label={`${t.review}: ${row.name}`}
                      className={buttonClass({ variant: 'glass', size: 'sm' })}
                    >
                      {t.review}
                    </Link>
                  ),
                },
              ]}
            />
            {onPage && totalCount > pageSize && (
              <div className="flex items-center justify-center gap-4 text-sm">
                <GlassButton variant="glass" size="sm" disabled={page === 1} onClick={() => onPage(page - 1)}>
                  {t.previous}
                </GlassButton>
                <span>{t.page(page, Math.ceil(totalCount / pageSize))}</span>
                <GlassButton variant="glass" size="sm" disabled={!hasNextPage} onClick={() => onPage(page + 1)}>
                  {t.next}
                </GlassButton>
              </div>
            )}
          </div>
        )
      }
    </QueryView>
  );
}

import { type CompanyFilter } from '@yallabroker/core';
import { GlassButton, GlassCard, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { onFields } from '../account/onFields';
import { CompanyTable } from './CompanyTable';
import { adminCopy } from '@yallabroker/core/copy';

const toNumber = (value: string) => (value ? Number(value) : undefined);

export function CompaniesPage() {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const [params] = useSearchParams();
  const [filter, setFilter] = useState<CompanyFilter>({ page: 1, search: params.get('q') ?? undefined });
  // A new filter starts again from the first page.
  const narrow = (change: CompanyFilter) => setFilter((current) => ({ ...current, ...change, page: 1 }));
  const options = (all: string, labels: Record<number, string>) => [
    { value: '', label: all },
    ...Object.entries(labels).map(([value, label]) => ({ value, label })),
  ];

  return (
    <GlassCard className="flex flex-col gap-6">
      <form
        role="search"
        aria-label={t.search}
        className="flex flex-wrap items-end gap-3"
        onSubmit={onFields<'search'>(({ search }) => narrow({ search }))}
      >
        <TextField name="search" type="search" label={t.search} defaultValue={filter.search} className="min-w-64 flex-1" />
        <SelectField
          label={t.filterStatus}
          options={options(t.allStatuses, t.status)}
          value={filter.status ?? ''}
          onChange={(event) => narrow({ status: toNumber(event.target.value) })}
        />
        <SelectField
          label={t.filterType}
          options={options(t.allTypes, t.type)}
          value={filter.companyType ?? ''}
          onChange={(event) => narrow({ companyType: toNumber(event.target.value) })}
        />
        <GlassButton type="submit" variant="glass" className="h-12">
          {t.searchButton}
        </GlassButton>
      </form>
      <CompanyTable
        label={t.company}
        filter={filter}
        onPage={(page) => setFilter((current) => ({ ...current, page }))}
      />
    </GlassCard>
  );
}

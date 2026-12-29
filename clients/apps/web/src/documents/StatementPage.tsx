import { useQuery } from '@tanstack/react-query';
import { commissionsApi, CommissionStatus, CompanyType, formatCurrency, formatDay, type CommissionRecordSummary } from '@yallabroker/core';
import { commissionsCopy } from '@yallabroker/core/copy';
import { EmptyState, SelectField, useLocale } from '@yallabroker/ui';
import { Wallet } from '@yallabroker/ui/icons';
import { useSearchParams } from 'react-router';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { useNow } from '../session/useNow';
import { documentCopy } from './copy';
import { PrintSheet } from './PrintSheet';

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

async function allRecords() {
  const records: CommissionRecordSummary[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { items } = await commissionsApi.listRecords({ page, pageSize: PAGE_SIZE });
    records.push(...items);
    if (items.length < PAGE_SIZE) break;
  }
  return records.filter(({ status }) => status !== CommissionStatus.Cancelled);
}

const sum = (records: CommissionRecordSummary[], pick: (record: CommissionRecordSummary) => number) => records.reduce((total, record) => total + pick(record), 0);

/** What one company owes the other: every commission between a developer and a brokerage, with what was paid. */
export function StatementPage() {
  const { locale } = useLocale();
  const t = documentCopy[locale];
  const user = useUser();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const isDeveloper = user.companyType === CompanyType.Developer;
  const records = useQuery({ queryKey: ['commissions', 'statement'], queryFn: allRecords });
  return (
    <QueryView query={records} shape="table">
      {(all) => {
        const partners = new Map(all.map((record) => (isDeveloper ? [record.brokerageTenantId, record.brokerageName] : [record.developerTenantId, record.developerName])));
        const chosen = params.get('company') ?? partners.keys().next().value ?? '';
        const shown = all.filter((record) => (isDeveloper ? record.brokerageTenantId : record.developerTenantId) === chosen);
        const [first] = shown;
        if (!first) return <EmptyState title={t.statementEmpty} icon={<Wallet className="size-7" />} />;
        const money = (amount: number) => formatCurrency(amount, first.currencyCode, locale);
        return (
          <PrintSheet
            title={t.statement}
            actions={
              <SelectField
                hideLabel
                label={t.chooseCompany}
                value={chosen}
                onChange={(event) => setParams({ company: event.target.value }, { replace: true })}
                options={[...partners].map(([value, label]) => ({ value, label }))}
              />
            }
            facts={[
              { label: t.developer, value: <bdi>{first.developerName}</bdi> },
              { label: t.between, value: <bdi>{first.brokerageName}</bdi> },
              { label: t.asOf, value: formatDay(new Date(now).toISOString(), locale) },
            ]}
            table={{
              headers: [t.record, t.deal, t.status, t.due, t.paid, t.left],
              keys: shown.map(({ id }) => id),
              rows: shown.map((record) => [
                <span key="n"><bdi dir="ltr">{record.referenceCode}</bdi><br />{formatDay(record.createdAtUtc, locale)}</span>,
                <span key="d"><bdi>{record.unitCode ?? record.projectName}</bdi><br /><bdi dir="ltr">{record.dealReference}</bdi></span>,
                commissionsCopy[locale].statuses[record.status],
                money(record.totalCommissionAmount),
                money(record.paidAmount),
                money(record.remainingAmount),
              ]),
            }}
            totals={[
              { label: t.totalDue, value: money(sum(shown, (record) => record.totalCommissionAmount)) },
              { label: t.totalPaid, value: money(sum(shown, (record) => record.paidAmount)) },
              { label: t.totalLeft, value: money(sum(shown, (record) => record.remainingAmount)) },
            ]}
            note={t.statementNote}
          />
        );
      }}
    </QueryView>
  );
}

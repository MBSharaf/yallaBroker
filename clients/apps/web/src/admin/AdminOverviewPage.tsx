import { useQueries } from '@tanstack/react-query';
import { admin, CompanyStatus, CompanyType, errorMessage } from '@yallabroker/core';
import { adminCopy } from '@yallabroker/core/copy';
import { BentoGrid, GlassButton, GlassCard, Notice, StatCard, useLocale } from '@yallabroker/ui';
import { BadgeCheck, Clock, SearchCheck } from 'lucide-react';
import { Link } from 'react-router';
import { CompanyTable } from './CompanyTable';

const { Approved, Pending, UnderReview } = CompanyStatus;
const COUNTS = [
  { status: Approved, companyType: CompanyType.Developer },
  { status: Approved, companyType: CompanyType.Brokerage },
  { status: Pending },
  { status: UnderReview },
];
const QUEUE = { status: Pending, pageSize: 5 };
const RETRY_LABEL = { en: 'Try again', ar: 'حاول مرة أخرى' } as const;

function StatValue({ value, loading }: { value?: number; loading: boolean }) {
  if (loading && value === undefined) {
    return (
      <span
        aria-hidden
        className="inline-block h-9 w-16 animate-pulse rounded-input bg-current/15 align-middle motion-reduce:animate-none"
      />
    );
  }
  return value ?? '–';
}

export function AdminOverviewPage() {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const countQueries = useQueries({
    queries: COUNTS.map((filter) => ({
      queryKey: ['companies', 'count', filter],
      queryFn: () => admin.companies({ ...filter, pageSize: 1 }),
    })),
  });
  const [devQuery, brokQuery, pendingQuery, reviewQuery] = countQueries;
  const developers = devQuery?.data?.totalCount;
  const brokerages = brokQuery?.data?.totalCount;
  const pending = pendingQuery?.data?.totalCount;
  const underReview = reviewQuery?.data?.totalCount;
  const verified =
    developers === undefined || brokerages === undefined ? undefined : developers + brokerages;

  const failedQuery = countQueries.find((q) => q.isError);
  const handleRetryCounts = () => {
    for (const q of countQueries) {
      if (q.isError) void q.refetch();
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {failedQuery && (
        <Notice
          tone="danger"
          action={
            <GlassButton variant="glass" size="sm" onClick={handleRetryCounts}>
              {RETRY_LABEL[locale]}
            </GlassButton>
          }
        >
          {errorMessage(failedQuery.error, locale)}
        </Notice>
      )}
      <BentoGrid className="md:grid-cols-3">
        <StatCard
          hero
          icon={BadgeCheck}
          label={t.stats.verified}
          value={<StatValue value={verified} loading={Boolean(devQuery?.isPending || brokQuery?.isPending)} />}
          note={t.stats.split(developers ?? 0, brokerages ?? 0)}
        />
        <StatCard
          icon={Clock}
          label={t.stats.pending}
          value={<StatValue value={pending} loading={Boolean(pendingQuery?.isPending)} />}
          note={t.stats.pendingNote}
        />
        <StatCard
          icon={SearchCheck}
          label={t.stats.review}
          value={<StatValue value={underReview} loading={Boolean(reviewQuery?.isPending)} />}
          note={t.stats.reviewNote}
        />
        <GlassCard className="md:col-span-3">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">{t.queue}</h2>
            <Link to="/admin/verification" className="text-sm font-semibold text-emerald-deep hover:underline">
              {t.viewAll}
            </Link>
          </div>
          <CompanyTable label={t.queue} filter={QUEUE} />
        </GlassCard>
      </BentoGrid>
    </div>
  );
}

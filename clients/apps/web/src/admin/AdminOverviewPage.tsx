import { useQueries } from '@tanstack/react-query';
import { admin, CompanyStatus, CompanyType } from '@yallabroker/core';
import { BentoGrid, GlassCard, StatCard, useLocale } from '@yallabroker/ui';
import { BadgeCheck, Clock, SearchCheck } from 'lucide-react';
import { Link } from 'react-router';
import { CompanyTable } from './CompanyTable';
import { adminCopy } from '@yallabroker/core/copy';

const { Approved, Pending, UnderReview } = CompanyStatus;
const COUNTS = [
  { status: Approved, companyType: CompanyType.Developer },
  { status: Approved, companyType: CompanyType.Brokerage },
  { status: Pending },
  { status: UnderReview },
];
const QUEUE = { status: Pending, pageSize: 5 };

export function AdminOverviewPage() {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const [developers, brokerages, pending, underReview] = useQueries({
    queries: COUNTS.map((filter) => ({
      queryKey: ['companies', 'count', filter],
      queryFn: () => admin.companies({ ...filter, pageSize: 1 }),
    })),
  }).map((query) => query.data?.totalCount);

  const verified =
    developers === undefined || brokerages === undefined ? undefined : developers + brokerages;

  return (
    <BentoGrid className="md:grid-cols-3">
      <StatCard
        hero
        icon={BadgeCheck}
        label={t.stats.verified}
        value={verified ?? '–'}
        note={t.stats.split(developers ?? 0, brokerages ?? 0)}
      />
      <StatCard icon={Clock} label={t.stats.pending} value={pending ?? '–'} note={t.stats.pendingNote} />
      <StatCard icon={SearchCheck} label={t.stats.review} value={underReview ?? '–'} note={t.stats.reviewNote} />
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
  );
}

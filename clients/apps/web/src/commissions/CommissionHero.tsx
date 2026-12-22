import { formatMoney, type CommissionOverviewSummary } from '@yallabroker/core';
import { Lines, useLocale } from '@yallabroker/ui';
import type { ReactNode } from 'react';

const copy = {
  en: {
    developer: 'All the commissions you owe brokerages',
    brokerage: 'All your commissions',
    paid: 'Paid', left: 'Left to pay', deals: 'Commissions',
    free: 'The platform takes no share', freeText: 'The whole commission is between you and the other company. The platform records it so both sides can see it.',
    waiting: 'Under review', ready: 'Ready to pay', done: 'Paid in full',
  },
  ar: {
    developer: 'كل عمولات شركات التسويق عندك',
    brokerage: 'كل عمولاتك',
    paid: 'اتدفع', left: 'فاضل', deals: 'عدد العمولات',
    free: 'المنصة مابتاخدش أي نسبة', freeText: 'العمولة كلها بينك وبين الشركة التانية. المنصة بتسجلها وتوضحها للطرفين بس.',
    waiting: 'لسه بتتراجع', ready: 'جاهزة للدفع', done: 'اتدفعت كلها',
  },
};

export function CommissionHero({ summary, isDeveloper, children }: { summary: CommissionOverviewSummary; isDeveloper: boolean; children?: ReactNode }) {
  const { locale } = useLocale();
  const t = copy[locale];
  const counts = [
    { label: t.waiting, value: summary.pendingCount + summary.eligibleCount },
    { label: t.ready, value: summary.approvedCount + summary.partiallyPaidCount },
    { label: t.done, value: summary.paidCount },
  ];
  const total = counts.reduce((sum, item) => sum + item.value, 0);
  const kinds = [
    { label: t.paid, value: formatMoney(summary.totalPaidAmount, locale, true), color: 'var(--s-available)' },
    { label: t.left, value: formatMoney(summary.totalRemainingAmount, locale, true), color: 'var(--s-reserved)' },
    { label: t.deals, value: total, color: 'var(--s-sold)' },
  ];
  return (
    <section className="s-hero slim">
      <div className="s-hero-text">
        <div>
          <p className="s-sub">{isDeveloper ? t.developer : t.brokerage}</p>
          <p className="s-big">{formatMoney(summary.totalCommissionAmount, locale, true)}</p>
        </div>
        <div aria-hidden className="s-seg">
          {summary.totalCommissionAmount === 0 && <i style={{ flexGrow: 1, background: 'var(--s-dim)' }} />}
          <i style={{ flexGrow: summary.totalPaidAmount, background: 'var(--s-available)' }} />
          <i style={{ flexGrow: summary.totalRemainingAmount, background: 'var(--s-reserved)' }} />
        </div>
        <div className="s-kinds k3">
          {kinds.map(({ label, value, color }) => (
            <div key={label}>
              <b>{value}</b>
              <span className="s-dot" style={{ background: color }} />
              {label}
            </div>
          ))}
        </div>
        {children && <div className="s-chips mt-auto pt-1">{children}</div>}
      </div>
      <div className="s-card">
        <h2 className="s-h2">{t.free}</h2>
        <p className="s-sub mb-3">{t.freeText}</p>
        <Lines items={counts.map((item) => ({ ...item, percent: total === 0 ? 0 : (item.value / total) * 100 }))} />
      </div>
    </section>
  );
}

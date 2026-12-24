import { formatMoney, type MarketplaceUnitCommission } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';

/** What the broker's company earns on a unit. */
export function CommissionNote({ commission }: { commission?: MarketplaceUnitCommission | null }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  if (!commission) return null;
  const rate = commission.ratePercent === null ? '' : ` (${commission.ratePercent}%)`;
  const bonus = commission.bonusAmount > 0 ? `${locale === 'ar' ? '، ' : ', '}${t.commissionBonus(formatMoney(commission.bonusAmount, locale))}` : '';
  return <p className="mt-2 text-sm font-medium">{`${t.commission}: ${formatMoney(commission.amount, locale)}${rate}${bonus}`}</p>;
}

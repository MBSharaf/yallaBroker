import { formatMoney, formatPercent, type MarketplaceUnitCommission } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { useLocale } from '../session/locale';
import { Txt } from '../ui/Txt';

/** What the broker's company earns on a unit. */
export function CommissionNote({ commission }: { commission?: MarketplaceUnitCommission | null }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  if (!commission) return null;
  const rate = commission.ratePercent === null ? '' : ` (${formatPercent(commission.ratePercent)})`;
  const bonus = commission.bonusAmount > 0 ? ` · ${t.commissionBonus(formatMoney(commission.bonusAmount, locale))}` : '';
  return <Txt look="small" bold>{`${t.commission}: ${formatMoney(commission.amount, locale)}${rate}${bonus}`}</Txt>;
}

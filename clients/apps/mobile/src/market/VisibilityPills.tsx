import { formatTimeRemaining, marketplaceCopy } from '@yallabroker/core/copy';
import { useLocale } from '../session/locale';
import { Pill } from '../ui/Pill';

interface Shown {
  isPrivateVipAccess: boolean;
  isEarlyAccessActive: boolean;
  earlyAccessEndsAtUtc: string | null;
  isSummaryOnly?: boolean;
}

/** Says why not every brokerage sees this project or unit. */
export function VisibilityPills({ item }: { item: Shown }) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const remaining = item.isEarlyAccessActive && item.earlyAccessEndsAtUtc ? formatTimeRemaining(item.earlyAccessEndsAtUtc, locale) : null;
  return (
    <>
      {item.isPrivateVipAccess && <Pill tone="gold" label={t.privatePartnerBadge} />}
      {item.isEarlyAccessActive && <Pill tone="gold" label={remaining ? `${t.earlyAccessBadge} · ${remaining}` : t.earlyAccessBadge} />}
      {item.isSummaryOnly && <Pill label={t.summaryOnlyBadge} />}
    </>
  );
}

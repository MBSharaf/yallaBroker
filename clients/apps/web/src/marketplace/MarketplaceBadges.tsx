import { formatTimeRemaining, marketplaceCopy } from '@yallabroker/core/copy';
import { StatusPill, useLocale } from '@yallabroker/ui';

interface VisibilityBadgesProps {
  isPrivateVipAccess: boolean;
  isEarlyAccessActive: boolean;
  isSummaryOnly?: boolean;
  earlyAccessEndsAtUtc: string | null;
}

export function VisibilityBadges({
  isPrivateVipAccess,
  isEarlyAccessActive,
  isSummaryOnly = false,
  earlyAccessEndsAtUtc,
}: VisibilityBadgesProps) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const remaining = isEarlyAccessActive && earlyAccessEndsAtUtc
    ? formatTimeRemaining(earlyAccessEndsAtUtc, locale)
    : null;

  return (
    <>
      {isPrivateVipAccess && (
        <StatusPill tone="vip">
          {t.privatePartnerBadge}
        </StatusPill>
      )}
      {isEarlyAccessActive && (
        <StatusPill tone="vip">
          {remaining ? `${t.earlyAccessBadge}${locale === 'ar' ? '، ' : ', '}${remaining}` : t.earlyAccessBadge}
        </StatusPill>
      )}
      {isSummaryOnly && (
        <StatusPill tone="neutral">
          {t.summaryOnlyBadge}
        </StatusPill>
      )}
    </>
  );
}

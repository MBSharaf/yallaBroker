import { marketplace, type SavedTargetKindValue } from '@yallabroker/core';
import { formatTimeRemaining, marketplaceCopy } from '@yallabroker/core/copy';
import { GlassButton, StatusPill, useLocale } from '@yallabroker/ui';
import { Bookmark, Clock, Crown, EyeOff, Lock, Sparkles } from 'lucide-react';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { MARKETPLACE_KEY } from './queries';

export function VerifiedVipBadge() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  return (
    <StatusPill tone="gold">
      <Crown aria-hidden className="size-3.5 shrink-0" />
      {t.verifiedVipBadge}
    </StatusPill>
  );
}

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
        <StatusPill tone="gold">
          <Lock aria-hidden className="size-3.5 shrink-0" />
          {t.privatePartnerBadge}
        </StatusPill>
      )}
      {isEarlyAccessActive && (
        <StatusPill tone="gold">
          <Clock aria-hidden className="size-3.5 shrink-0" />
          {remaining ? `${t.earlyAccessBadge} · ${remaining}` : t.earlyAccessBadge}
        </StatusPill>
      )}
      {isSummaryOnly && (
        <StatusPill tone="neutral">
          <EyeOff aria-hidden className="size-3.5 shrink-0" />
          {t.summaryOnlyBadge}
        </StatusPill>
      )}
    </>
  );
}

export function FeaturedSlotBadge({ label }: { label: string }) {
  return (
    <StatusPill tone="gold">
      <Sparkles aria-hidden className="size-3.5 shrink-0" />
      {label}
    </StatusPill>
  );
}

interface SaveItemButtonProps {
  targetKind: SavedTargetKindValue;
  targetId: string;
  isSaved: boolean;
  size?: 'sm' | 'md';
}

export function SaveItemButton({ targetKind, targetId, isSaved, size = 'sm' }: SaveItemButtonProps) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const { can } = usePermissions();

  const toggle = useAction(
    () => (isSaved ? marketplace.unsave(targetKind, targetId) : marketplace.save(targetKind, targetId)),
    {
      done: isSaved ? t.actions.savedRemoved : t.actions.savedAdded,
      refresh: [MARKETPLACE_KEY],
    },
  );

  if (!can('marketplace.saved.manage')) return null;

  return (
    <GlassButton
      size={size}
      variant={isSaved ? 'primary' : 'glass'}
      disabled={toggle.busy}
      aria-pressed={isSaved}
      onClick={() => toggle.run(undefined)}
    >
      <Bookmark aria-hidden className="size-4" />
      {isSaved ? t.actions.saved : t.actions.save}
    </GlassButton>
  );
}

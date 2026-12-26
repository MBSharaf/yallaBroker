import type { PlanFeature } from '@yallabroker/core';
import { upgradeCopy } from '@yallabroker/core/copy';
import { buttonClass, GlassCard, useLocale } from '@yallabroker/ui';
import { Crown } from '@yallabroker/ui/icons';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { usePermissions } from './permissions';

/** Takes the place of a feature that the company's plan does not include. */
export function UpgradeCard({ feature }: { feature: PlanFeature }) {
  const { locale } = useLocale();
  const t = upgradeCopy[locale];
  const { can } = usePermissions();
  return (
    <GlassCard className="flex flex-col items-center gap-3 p-8 text-center">
      <Crown aria-hidden className="size-7" />
      <h2 className="s-h2">{t.title}</h2>
      <p className="s-sub">{t.text[feature]}</p>
      {can('billing.manage') ? <Link to="/portal/billing" className={buttonClass()}>{t.action}</Link> : <p className="s-sub">{t.askOwner}</p>}
    </GlassCard>
  );
}

/** Shows the page, or the way to upgrade. The server refuses the feature by itself. */
export function PlanGate({ feature, children }: { feature: PlanFeature; children: ReactNode }) {
  const { checking, locked } = usePermissions();
  if (checking) return null;
  return locked(feature) ? <UpgradeCard feature={feature} /> : children;
}

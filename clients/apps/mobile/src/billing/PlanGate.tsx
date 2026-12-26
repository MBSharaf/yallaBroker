import type { PlanFeature } from '@yallabroker/core';
import { upgradeCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import type { ComponentType } from 'react';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

/** Takes the place of a feature that the company's plan does not include. */
export function UpgradeCard({ feature }: { feature: PlanFeature }) {
  const { locale } = useLocale();
  const t = upgradeCopy[locale];
  const { can } = usePermissions();
  return (
    <Card>
      <Txt look="heading">{t.title}</Txt>
      <Txt look="small" color={colors.slate600}>{t.text[feature]}</Txt>
      {can('billing.manage') ? <Button label={t.action} onPress={() => router.push('/plans')} /> : <Txt look="small" color={colors.slate600}>{t.askOwner}</Txt>}
    </Card>
  );
}

/** Opens the screen, or the way to upgrade. The server refuses the feature by itself. */
export function withPlanFeature(feature: PlanFeature, title: Record<'en' | 'ar', string>, Page: ComponentType) {
  return function PlanGatedScreen() {
    const { locale } = useLocale();
    const { checking, locked } = usePermissions();
    if (checking) return null;
    return locked(feature) ? <Screen title={title[locale]}><UpgradeCard feature={feature} /></Screen> : <Page />;
  };
}

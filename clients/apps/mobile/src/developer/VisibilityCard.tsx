import { VisibilityMode } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { UpgradeCard } from '../billing/PlanGate';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Choices } from '../ui/Choices';
import { Notice } from '../ui/Pill';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { DEVELOPER_KEY } from './queries';

interface VisibilityCardProps {
  item: { visibilityMode: number; earlyAccessEndsAtUtc: string | null };
  onSave: (mode: number, durationHours?: number) => Promise<unknown>;
}

export function VisibilityCard({ item, onSave }: VisibilityCardProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can, locked } = usePermissions();
  const [mode, setMode] = useState(item.visibilityMode);
  const [hours, setHours] = useState(24);
  const early = mode === VisibilityMode.PlatformVipEarlyAccess;
  const closed = mode === VisibilityMode.MyVipPartnersOnly && mode !== item.visibilityMode && locked('vip_partners');
  const save = useAction(() => onSave(mode, early ? hours : undefined), { refresh: [DEVELOPER_KEY] });
  const modes = Object.values(VisibilityMode).filter(
    (value) =>
      value === item.visibilityMode ||
      (value === VisibilityMode.PlatformVipEarlyAccess
        ? can('visibility.early_access.toggle')
        : can('visibility.manage_mode') ||
          (value === VisibilityMode.Public &&
            item.visibilityMode === VisibilityMode.PlatformVipEarlyAccess &&
            can('visibility.early_access.toggle'))),
  );
  if (modes.length < 2) return null;

  return (
    <Card>
      <Txt look="heading">{t.visibility}</Txt>
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      <Choices label={t.visibility} value={mode} onChange={setMode} options={modes.map((value) => ({ value, label: t.visibilityModes[value]?.title ?? '' }))} />
      <Txt look="small" color={colors.slate600}>{t.visibilityModes[mode]?.text}</Txt>
      {early && <Choices label={t.duration} value={hours} onChange={setHours} options={[24, 48].map((value) => ({ value, label: t.hours(value) }))} />}
      {closed && <UpgradeCard feature="vip_partners" />}
      <Button variant="glass" label={t.save} busy={save.busy} disabled={closed || mode === item.visibilityMode && !early} onPress={() => save.run()} />
    </Card>
  );
}

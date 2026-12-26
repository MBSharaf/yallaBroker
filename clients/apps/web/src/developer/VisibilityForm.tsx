import { formatDate, VisibilityMode } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, Notice, RoleCards, SelectField, useLocale } from '@yallabroker/ui';
import { Crown, Eye, ListFilter, Users } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { UpgradeCard } from '../portal/PlanGate';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { DEVELOPER_KEY } from './queries';

const ICONS = {
  [VisibilityMode.Public]: Eye,
  [VisibilityMode.SummaryOnly]: ListFilter,
  [VisibilityMode.MyVipPartnersOnly]: Users,
  [VisibilityMode.PlatformVipEarlyAccess]: Crown,
};
const DURATIONS = [24, 48];

interface VisibilityFormProps {
  item: { visibilityMode: number; earlyAccessEndsAtUtc: string | null };
  note?: string;
  onSave: (mode: number, durationHours?: number) => Promise<unknown>;
  onDone: () => void;
}

export function VisibilityForm({ item, note, onSave, onDone }: VisibilityFormProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can, locked } = usePermissions();
  const [mode, setMode] = useState(String(item.visibilityMode));
  const [hours, setHours] = useState(String(DURATIONS[0]));
  const early = Number(mode) === VisibilityMode.PlatformVipEarlyAccess;
  const closed = Number(mode) === VisibilityMode.MyVipPartnersOnly && Number(mode) !== item.visibilityMode && locked('vip_partners');
  const save = useAction(() => onSave(Number(mode), early ? Number(hours) : undefined), {
    done: t.visibilitySaved,
    refresh: [DEVELOPER_KEY],
    onDone,
  });
  // People without the general right may still start early access and end it.
  const allowed = Object.values(VisibilityMode).filter(
    (value) =>
      value === item.visibilityMode ||
      (value === VisibilityMode.PlatformVipEarlyAccess
        ? can('visibility.early_access.toggle')
        : can('visibility.manage_mode') ||
          (value === VisibilityMode.Public && item.visibilityMode === VisibilityMode.PlatformVipEarlyAccess && can('visibility.early_access.toggle'))),
  );

  return (
    <div className="flex flex-col gap-5">
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      {item.earlyAccessEndsAtUtc && <Notice tone="gold">{`${t.opensToAll}: ${formatDate(item.earlyAccessEndsAtUtc, locale)}`}</Notice>}
      <RoleCards
        label={t.visibility}
        value={mode}
        onValueChange={setMode}
        options={allowed.map((value) => ({
          value: String(value),
          icon: ICONS[value],
          title: t.visibilityModes[value]?.title ?? '',
          description: t.visibilityModes[value]?.text ?? '',
        }))}
      />
      {early && (
        <SelectField
          label={t.duration}
          value={hours}
          onChange={(event) => setHours(event.target.value)}
          options={DURATIONS.map((value) => ({ value: String(value), label: t.hours(value) }))}
        />
      )}
      {closed && <UpgradeCard feature="vip_partners" />}
      {note && <p className="text-sm text-ink-soft">{note}</p>}
      <GlassButton disabled={save.busy || closed} onClick={() => save.run()}>{t.save}</GlassButton>
    </div>
  );
}

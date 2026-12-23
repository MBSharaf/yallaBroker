import { Tabs } from '@base-ui/react/tabs';
import {
  catalog,
  CatalogAssetOwnerKind,
  CatalogAssetRole,
  formatMoney,
  VisibilityTargetKind,
  type Unit,
  type UnitInput,
} from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, Notice, SegmentedTabs, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { AskPriceApproval, NEEDS_APPROVAL } from '../control/AskPriceApproval';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { ConfirmDialog } from '../team/ConfirmDialog';
import { optionsOf } from './formValues';
import { GrantsSection } from './GrantsSection';
import { MediaSection } from './MediaSection';
import { DEVELOPER_KEY } from './queries';
import { UnitForm } from './UnitForm';
import { UnitHistoryList } from './UnitHistoryList';
import { VisibilityForm } from './VisibilityForm';

export function NewUnitDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const create = useAction(
    ({ input, price }: { input: UnitInput; price: number }) => catalog.createUnit(projectId, input, price),
    { done: t.saved, refresh: [DEVELOPER_KEY], onDone: onClose },
  );
  return (
    <Modal open size="wide" onClose={onClose} closeLabel={t.close} title={t.newUnit}>
      <UnitForm busy={create.busy} error={create.error} onSubmit={(input, price) => create.run({ input, price })} />
    </Modal>
  );
}

type UnitTab = 'quick' | 'details' | 'visibility' | 'history';

export function UnitDialog({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const [tab, setTab] = useState<UnitTab>('quick');
  const [deleting, setDeleting] = useState(false);

  const options = { refresh: [DEVELOPER_KEY], onDone: onClose };
  const update = useAction((input: UnitInput) => catalog.updateUnit(unit, input), { ...options, done: t.saved });
  const price = useAction((value: number) => catalog.setPrice(unit, value), { ...options, done: t.priceSaved });
  const status = useAction((value: number) => catalog.setUnitStatus(unit, value), { ...options, done: t.statusSaved });
  const remove = useAction(() => catalog.deleteUnit(unit.id), { ...options, done: t.deleted });
  const [asked, setAsked] = useState(unit.price);
  const needsApproval = price.code === NEEDS_APPROVAL;
  const quickError = needsApproval ? status.error : (price.error ?? status.error);

  const tabs: { value: UnitTab; label: string }[] = [
    { value: 'quick', label: `${t.status} · ${t.fieldPrice}` },
    ...(can('units.edit') ? [{ value: 'details' as const, label: t.details }] : []),
    ...(can('visibility.manage_mode') || can('visibility.early_access.toggle')
      ? [{ value: 'visibility' as const, label: t.visibility }]
      : []),
    { value: 'history', label: t.history },
  ];

  if (deleting) {
    return (
      <ConfirmDialog
        title={`${t.delete}: ${unit.code}`}
        text={t.deleteUnitText}
        confirmLabel={t.delete}
        busy={remove.busy}
        error={remove.error}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.run()}
      />
    );
  }

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      closeLabel={t.close}
      title={`${t.unit} ${unit.code}`}
      description={`${t.unitTypes[unit.type]} · ${unit.areaSqm} ${t.sqm} · ${formatMoney(unit.price, locale)}`}
    >
      <Tabs.Root value={tab} onValueChange={(next) => setTab(next as UnitTab)} className="flex flex-col gap-6">
        <SegmentedTabs label={`${t.unit} ${unit.code}`} options={tabs} />
        <Tabs.Panel value="quick" className="flex flex-col gap-6">
          {quickError && <Notice tone="danger">{quickError}</Notice>}
          {can('units.status.edit') && (
            <form className="flex flex-wrap items-end gap-3" onSubmit={onFields<'status'>((fields) => status.run(Number(fields.status)))}>
              <SelectField name="status" label={t.status} defaultValue={String(unit.status)} options={optionsOf(t.unitStatus)} className="min-w-48 flex-1" />
              <GlassButton type="submit" variant="glass" disabled={status.busy}>{t.saveStatus}</GlassButton>
            </form>
          )}
          {needsApproval && <AskPriceApproval key={asked} unit={unit} price={asked} />}
          {can('units.price.edit') && (
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={onFields<'price'>((fields) => {
                setAsked(Number(fields.price));
                price.run(Number(fields.price));
              })}
            >
              <TextField name="price" label={t.price} type="number" min={1} step="0.01" defaultValue={unit.price} required className="min-w-48 flex-1" />
              <GlassButton type="submit" variant="glass" disabled={price.busy}>{t.savePrice}</GlassButton>
            </form>
          )}
          {can('units.delete') && (
            <GlassButton variant="ghost" className="self-start text-danger" onClick={() => setDeleting(true)}>
              {t.delete}
            </GlassButton>
          )}
        </Tabs.Panel>
        <Tabs.Panel value="details" className="flex flex-col gap-5">
          <UnitForm unit={unit} busy={update.busy} error={update.error} onSubmit={(input) => update.run(input)} />
          <MediaSection
            ownerKind={CatalogAssetOwnerKind.Unit}
            ownerId={unit.id}
            roles={[CatalogAssetRole.GalleryImage, CatalogAssetRole.FloorPlan, CatalogAssetRole.Document]}
          />
        </Tabs.Panel>
        <Tabs.Panel value="visibility" className="flex flex-col gap-5">
          <VisibilityForm
            item={unit}
            note={t.unitVisibilityNote}
            onSave={(mode, hours) => catalog.setUnitVisibility(unit.id, mode, hours)}
            onDone={onClose}
          />
          <GrantsSection targetKind={VisibilityTargetKind.Unit} targetId={unit.id} />
        </Tabs.Panel>
        <Tabs.Panel value="history">
          <UnitHistoryList unit={unit} />
        </Tabs.Panel>
      </Tabs.Root>
    </Modal>
  );
}

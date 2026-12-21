import { useQuery } from '@tanstack/react-query';
import { Tabs } from '@base-ui/react/tabs';
import { catalog, CatalogAssetOwnerKind, CatalogAssetRole, formatDate, formatMoney, VisibilityTargetKind, type Unit, type UnitInput } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, Notice, SegmentedTabs, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { ConfirmDialog } from '../team/ConfirmDialog';
import { numberOrNull, optionsOf, textOrNull } from './formValues';
import { GrantsSection } from './GrantsSection';
import { MediaSection } from './MediaSection';
import { UnitStatusPill } from './pills';
import { DEVELOPER_KEY } from './queries';
import { VisibilityForm } from './VisibilityForm';

type Field = keyof UnitInput | 'price';

interface UnitFormProps {
  unit?: Unit;
  busy: boolean;
  error?: string;
  onSubmit: (input: UnitInput, price: number) => void;
}

function UnitForm({ unit, busy, error, onSubmit }: UnitFormProps) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  return (
    <form
      className="grid gap-5 sm:grid-cols-2"
      onSubmit={onFields<Field>((fields) =>
        onSubmit(
          {
            code: fields.code,
            type: Number(fields.type),
            areaSqm: Number(fields.areaSqm),
            bedrooms: numberOrNull(fields.bedrooms),
            bathrooms: numberOrNull(fields.bathrooms),
            floor: textOrNull(fields.floor),
            view: textOrNull(fields.view),
            finishing: textOrNull(fields.finishing),
            downPayment: numberOrNull(fields.downPayment),
            description: textOrNull(fields.description),
          },
          Number(fields.price),
        ),
      )}
    >
      {error && <div className="sm:col-span-2"><Notice tone="danger">{error}</Notice></div>}
      <TextField name="code" label={t.code} dir="ltr" defaultValue={unit?.code} maxLength={50} required />
      <SelectField name="type" label={t.type} defaultValue={String(unit?.type ?? 1)} options={optionsOf(t.unitTypes)} />
      {!unit && <TextField name="price" label={t.price} type="number" min={1} step="0.01" required />}
      <TextField name="areaSqm" label={t.area} type="number" min={0.01} step="0.01" defaultValue={unit?.areaSqm} required />
      <TextField name="downPayment" label={t.downPayment} type="number" min={0} step="0.01" defaultValue={unit?.downPayment ?? ''} />
      <TextField name="bedrooms" label={t.bedrooms} type="number" min={0} max={50} defaultValue={unit?.bedrooms ?? ''} />
      <TextField name="bathrooms" label={t.bathrooms} type="number" min={0} max={50} defaultValue={unit?.bathrooms ?? ''} />
      <TextField name="floor" label={t.floor} defaultValue={unit?.floor ?? ''} maxLength={50} />
      <TextField name="view" label={t.view} defaultValue={unit?.view ?? ''} maxLength={100} />
      <TextField name="finishing" label={t.finishing} defaultValue={unit?.finishing ?? ''} maxLength={100} />
      <TextField name="description" label={t.description} defaultValue={unit?.description ?? ''} maxLength={2000} className="sm:col-span-2" />
      <GlassButton type="submit" disabled={busy} className="sm:col-span-2">{t.save}</GlassButton>
    </form>
  );
}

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

type Tab = 'quick' | 'details' | 'visibility' | 'history';

export function UnitDialog({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const [tab, setTab] = useState<Tab>('quick');
  const [deleting, setDeleting] = useState(false);
  const options = { refresh: [DEVELOPER_KEY], onDone: onClose };
  const update = useAction((input: UnitInput) => catalog.updateUnit(unit, input), { ...options, done: t.saved });
  const price = useAction((value: number) => catalog.setPrice(unit, value), { ...options, done: t.priceSaved });
  const status = useAction((value: number) => catalog.setUnitStatus(unit, value), { ...options, done: t.statusSaved });
  const remove = useAction(() => catalog.deleteUnit(unit.id), { ...options, done: t.deleted });
  const quickError = price.error ?? status.error;

  const tabs: { value: Tab; label: string }[] = [
    { value: 'quick', label: `${t.status} · ${t.fieldPrice}` },
    ...(can('units.edit') ? [{ value: 'details' as const, label: t.details }] : []),
    ...(can('visibility.manage_mode') || can('visibility.early_access.toggle') ? [{ value: 'visibility' as const, label: t.visibility }] : []),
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
    <Modal open size="wide" onClose={onClose} closeLabel={t.close} title={`${t.unit} ${unit.code}`} description={`${t.unitTypes[unit.type]} · ${unit.areaSqm} ${t.sqm} · ${formatMoney(unit.price, locale)}`}>
      <Tabs.Root value={tab} onValueChange={(next) => setTab(next as Tab)} className="flex flex-col gap-6">
        <SegmentedTabs label={`${t.unit} ${unit.code}`} options={tabs} />
        <Tabs.Panel value="quick" className="flex flex-col gap-6">
          {quickError && <Notice tone="danger">{quickError}</Notice>}
          {can('units.status.edit') && (
            <form className="flex flex-wrap items-end gap-3" onSubmit={onFields<'status'>((fields) => status.run(Number(fields.status)))}>
              <SelectField name="status" label={t.status} defaultValue={String(unit.status)} options={optionsOf(t.unitStatus)} className="min-w-48 flex-1" />
              <GlassButton type="submit" variant="glass" disabled={status.busy}>{t.saveStatus}</GlassButton>
            </form>
          )}
          {can('units.price.edit') && (
            <form className="flex flex-wrap items-end gap-3" onSubmit={onFields<'price'>((fields) => price.run(Number(fields.price)))}>
              <TextField name="price" label={t.price} type="number" min={1} step="0.01" defaultValue={unit.price} required className="min-w-48 flex-1" />
              <GlassButton type="submit" variant="glass" disabled={price.busy}>{t.savePrice}</GlassButton>
            </form>
          )}
          {can('units.delete') && (
            <GlassButton variant="ghost" className="self-start text-danger!" onClick={() => setDeleting(true)}>{t.delete}</GlassButton>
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
          <VisibilityForm item={unit} note={t.unitVisibilityNote} onSave={(mode, hours) => catalog.setUnitVisibility(unit.id, mode, hours)} onDone={onClose} />
          <GrantsSection targetKind={VisibilityTargetKind.Unit} targetId={unit.id} />
        </Tabs.Panel>
        <Tabs.Panel value="history"><History unit={unit} /></Tabs.Panel>
      </Tabs.Root>
    </Modal>
  );
}

function History({ unit }: { unit: Unit }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const history = useQuery({ queryKey: [...DEVELOPER_KEY, 'history', unit.id], queryFn: () => catalog.unitHistory(unit.id) });
  return (
    <QueryView query={history}>
      {({ prices, statuses }) => {
        const entries = [
          ...prices.map((entry) => ({ ...entry, change: <><del className="text-ink-soft">{formatMoney(entry.oldPrice, locale)}</del> <ins className="font-semibold no-underline">{formatMoney(entry.newPrice, locale)}</ins></> })),
          ...statuses.map((entry) => ({ ...entry, change: <UnitStatusPill status={entry.newStatus} /> })),
        ].toSorted((a, b) => b.changedAtUtc.localeCompare(a.changedAtUtc));
        return entries.length === 0 ? (
          <p className="py-6 text-center text-ink-soft">{t.noHistory}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-ink/10">
            {entries.map((entry, index) => (
              <li key={index} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm">
                <span className="tabular-nums">{entry.change}</span>
                <span className="text-ink-soft">{formatDate(entry.changedAtUtc, locale)} · {entry.source === 2 ? t.byImport : t.byHand}</span>
              </li>
            ))}
          </ul>
        );
      }}
    </QueryView>
  );
}

import { useQuery } from '@tanstack/react-query';
import { catalog, formatDate, formatMoney, type UnitOffer } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Modal, Notice, SelectField, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { Plus, StopCircle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { numberOrNull, textOrNull } from './formValues';
import { DEVELOPER_KEY, projectsQuery } from './queries';

export function OffersPage() {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const [creating, setCreating] = useState(false);
  const offers = useQuery({ queryKey: [...DEVELOPER_KEY, 'offers'], queryFn: () => catalog.offers() });
  const projects = useQuery(projectsQuery).data ?? [];
  const stop = useAction((id: string) => catalog.stopOffer(id), { done: t.saved, refresh: [DEVELOPER_KEY] });
  const remove = useAction((id: string) => catalog.deleteOffer(id), { done: t.deleted, refresh: [DEVELOPER_KEY] });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-extrabold">{t.offers.title}</h2>
        {can('units.offers.manage') && projects.length > 0 && (
          <GlassButton onClick={() => setCreating(true)}>
            <Plus aria-hidden className="size-4" />
            {t.offers.newOffer}
          </GlassButton>
        )}
      </div>
      {(stop.error || remove.error) && <Notice tone="danger">{stop.error ?? remove.error}</Notice>}
      <QueryView query={offers}>
        {(items) =>
          items.length === 0 ? (
            <GlassCard><p className="py-10 text-center text-ink-soft">{t.offers.none}</p></GlassCard>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {items.map((offer) => (
                <OfferCard
                  key={offer.id}
                  offer={offer}
                  busy={stop.busy || remove.busy}
                  onStop={() => stop.run(offer.id)}
                  onDelete={() => remove.run(offer.id)}
                />
              ))}
            </div>
          )
        }
      </QueryView>
      {creating && (
        <NewOfferDialog
          projects={projects.map((p) => ({ value: p.id, label: p.name }))}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}

function OfferCard({ offer, busy, onStop, onDelete }: { offer: UnitOffer; busy: boolean; onStop: () => void; onDelete: () => void }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  return (
    <GlassCard className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusPill tone={offer.isActive ? 'success' : 'neutral'}>{offer.isActive ? t.offers.active : t.offers.stopped}</StatusPill>
        {offer.discountPercent !== null && <StatusPill tone="gold">{`-${offer.discountPercent}%`}</StatusPill>}
        {offer.offerPrice !== null && <StatusPill tone="gold">{formatMoney(offer.offerPrice, locale)}</StatusPill>}
      </div>
      <div>
        <h3 className="text-lg font-bold wrap-anywhere">{offer.title}</h3>
        <p className="mt-1 text-xs font-semibold text-emerald-deep">
          {offer.projectName} · {offer.unitCode ?? t.offers.projectWide}
        </p>
        {offer.description && <p className="mt-2 text-sm text-ink-soft wrap-anywhere">{offer.description}</p>}
        {offer.endsAtUtc && <p className="mt-2 text-xs text-ink-soft">{t.offers.endsAt}: {formatDate(offer.endsAtUtc, locale)}</p>}
      </div>
      {can('units.offers.manage') && (
        <div className="mt-auto flex flex-wrap gap-2 border-t border-hairline pt-4">
          {offer.isActive && (
            <GlassButton size="sm" variant="glass" disabled={busy} onClick={onStop}>
              <StopCircle aria-hidden className="size-4" />
              {t.offers.stop}
            </GlassButton>
          )}
          <GlassButton size="sm" variant="ghost" className="ms-auto text-danger!" disabled={busy} onClick={onDelete}>
            <Trash2 aria-hidden className="size-4" />
            {t.delete}
          </GlassButton>
        </div>
      )}
    </GlassCard>
  );
}

function NewOfferDialog({ projects, onClose }: { projects: { value: string; label: string }[]; onClose: () => void }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const create = useAction(
    (fields: { projectId: string; title: string; description: string; discountPercent: string; offerPrice: string; endsAt: string }) =>
      catalog.createOffer({
        projectId: fields.projectId,
        title: fields.title,
        description: textOrNull(fields.description),
        discountPercent: numberOrNull(fields.discountPercent),
        offerPrice: numberOrNull(fields.offerPrice),
        startsAtUtc: new Date().toISOString(),
        endsAtUtc: fields.endsAt ? new Date(`${fields.endsAt}T23:59:59Z`).toISOString() : null,
      }),
    { done: t.saved, refresh: [DEVELOPER_KEY], onDone: onClose },
  );

  return (
    <Modal open size="wide" onClose={onClose} closeLabel={t.close} title={t.offers.newOffer}>
      <form
        className="grid gap-5 sm:grid-cols-2"
        onSubmit={onFields<'projectId' | 'title' | 'description' | 'discountPercent' | 'offerPrice' | 'endsAt'>((fields) => create.run(fields))}
      >
        {create.error && <div className="sm:col-span-2"><Notice tone="danger">{create.error}</Notice></div>}
        <SelectField name="projectId" label={t.project} defaultValue={projects[0]?.value ?? ''} options={projects} />
        <TextField name="title" label={t.offers.fieldTitle} maxLength={200} required />
        <TextField name="discountPercent" label={t.offers.discountPercent} type="number" min={0.01} max={95} step="0.01" />
        <TextField name="offerPrice" label={t.offers.offerPrice} type="number" min={1} step="0.01" />
        <TextField name="endsAt" label={t.offers.endsAt} type="date" dir="ltr" />
        <TextField name="description" label={t.offers.fieldDesc} maxLength={1000} className="sm:col-span-2" />
        <GlassButton type="submit" disabled={create.busy} className="sm:col-span-2">{t.save}</GlassButton>
      </form>
    </Modal>
  );
}

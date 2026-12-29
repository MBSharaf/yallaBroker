import { useQuery } from '@tanstack/react-query';
import { catalog, formatDay, formatMoney, type OfferInput, type Project, type UnitOffer } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { EmptyState, GlassButton, GlassCard, Modal, Notice, SelectField, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { Percent, Plus, Trash2 } from '@yallabroker/ui/icons';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { developerCopy } from './copy';
import { numberOrNull, textOrNull } from './formValues';
import { allUnitsQuery, DEVELOPER_KEY, offersQuery, projectsQuery } from './queries';

const WEEK = 7 * 86_400_000;

export function OffersPage() {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const own = developerCopy[locale];
  const { can } = usePermissions();
  const [params] = useSearchParams();
  const [creating, setCreating] = useState(params.has('project'));
  const offers = useQuery(offersQuery);
  const projects = useQuery(projectsQuery).data ?? [];
  const mayManage = can('units.offers.manage');
  const refresh = [DEVELOPER_KEY];
  const extend = useAction(
    (offer: UnitOffer) =>
      catalog.updateOffer(offer.id, {
        ...offer,
        endsAtUtc: new Date(Math.max(Date.now(), offer.endsAtUtc ? Date.parse(offer.endsAtUtc) : 0) + WEEK).toISOString(),
      }),
    { done: own.extended, refresh },
  );
  const stop = useAction((id: string) => catalog.stopOffer(id), { done: t.saved, refresh });
  const remove = useAction((id: string) => catalog.deleteOffer(id), { done: t.deleted, refresh });
  const error = extend.error ?? stop.error ?? remove.error;
  const addButton = mayManage && projects.length > 0 && (
    <GlassButton onClick={() => setCreating(true)}>
      <Plus aria-hidden className="size-4" />
      {t.offers.newOffer}
    </GlassButton>
  );

  return (
    <div className="s-row">
      {error && <Notice tone="danger">{error}</Notice>}
      <QueryView query={offers} shape="cards">
        {(items) =>
          items.length === 0 ? (
            <EmptyState title={t.offers.none} icon={<Percent className="size-7" />}>{addButton}</EmptyState>
          ) : (
            <>
              {addButton && <div>{addButton}</div>}
              {[true, false].map((active) => {
                const shown = items.filter((offer) => offer.isActive === active);
                return shown.length === 0 ? null : (
                  <section key={String(active)}>
                    <h2 className="s-h2 mb-3 px-1.5">{active ? own.running : own.finished}</h2>
                    <div className="s-row s-g3">
                      {shown.map((offer) => (
                        <OfferCard key={offer.id} offer={offer}>
                          {mayManage && (
                            <>
                              {active && offer.endsAtUtc && <GlassButton size="sm" disabled={extend.busy} onClick={() => extend.run(offer)}>{own.extend}</GlassButton>}
                              {active && <GlassButton size="sm" variant="glass" disabled={stop.busy} onClick={() => stop.run(offer.id)}>{t.offers.stop}</GlassButton>}
                              <GlassButton size="sm" variant="glass" className="text-danger" disabled={remove.busy} aria-label={`${t.delete}: ${offer.title}`} onClick={() => remove.run(offer.id)}>
                                <Trash2 aria-hidden className="size-4" />
                              </GlassButton>
                            </>
                          )}
                        </OfferCard>
                      ))}
                    </div>
                  </section>
                );
              })}
            </>
          )
        }
      </QueryView>
      {creating && mayManage && projects.length > 0 && (
        <NewOfferDialog projects={projects} projectId={params.get('project')} unitId={params.get('unit')} onClose={() => setCreating(false)} />
      )}
    </div>
  );
}

function OfferCard({ offer, children }: { offer: UnitOffer; children: ReactNode }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const own = developerCopy[locale];
  return (
    <GlassCard className="flex flex-col gap-3">
      <div className="s-chips">
        <StatusPill tone={offer.isActive ? 'success' : 'neutral'}>{offer.isActive ? t.offers.active : t.offers.stopped}</StatusPill>
        {offer.discountPercent !== null && <StatusPill tone="lime"><bdi dir="ltr">{`-${offer.discountPercent}%`}</bdi></StatusPill>}
        {offer.offerPrice !== null && <StatusPill tone="vip">{formatMoney(offer.offerPrice, locale)}</StatusPill>}
      </div>
      <div>
        <h3 className="s-h2 wrap-anywhere">{offer.title}</h3>
        <p className="s-sub"><bdi>{offer.projectName}</bdi> · {offer.unitCode ? <bdi dir="ltr">{offer.unitCode}</bdi> : own.whole}</p>
      </div>
      {offer.description && <p className="text-sm wrap-anywhere">{offer.description}</p>}
      <p className="s-sub">{offer.endsAtUtc ? own.until(formatDay(offer.endsAtUtc, locale)) : own.openEnd}</p>
      <div className="s-chips mt-auto">{children}</div>
    </GlassCard>
  );
}

function NewOfferDialog({ projects, projectId, unitId, onClose }: { projects: Project[]; projectId: string | null; unitId: string | null; onClose: () => void }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const own = developerCopy[locale];
  const [chosen, setChosen] = useState(projects.find((project) => project.id === projectId)?.id ?? projects[0]?.id ?? '');
  const units = useQuery({ ...allUnitsQuery(chosen), enabled: chosen !== '' }).data ?? [];
  const [unit, setUnit] = useState(unitId ?? '');
  const [discount, setDiscount] = useState('');
  const price = units.find((item) => item.id === unit)?.price;
  const after = price && discount ? Math.round(price * (1 - Number(discount) / 100)) : undefined;
  const create = useAction((input: OfferInput) => catalog.createOffer(input), { done: t.saved, refresh: [DEVELOPER_KEY], onDone: onClose });

  return (
    <Modal open size="wide" onClose={onClose} closeLabel={t.close} title={t.offers.newOffer}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={onFields<'title' | 'description' | 'offerPrice' | 'endsAt'>((fields) =>
          create.run({
            projectId: chosen,
            unitId: unit || null,
            title: fields.title,
            description: textOrNull(fields.description),
            discountPercent: numberOrNull(discount),
            offerPrice: numberOrNull(fields.offerPrice),
            startsAtUtc: new Date().toISOString(),
            endsAtUtc: fields.endsAt ? new Date(`${fields.endsAt}T23:59:59Z`).toISOString() : null,
          }),
        )}
      >
        {create.error && <div className="sm:col-span-2"><Notice tone="danger">{create.error}</Notice></div>}
        <SelectField
          label={t.project}
          value={chosen}
          onChange={(event) => {
            setChosen(event.target.value);
            setUnit('');
          }}
          options={projects.map((project) => ({ value: project.id, label: project.name }))}
        />
        <SelectField
          label={own.onWhat}
          value={unit}
          onChange={(event) => setUnit(event.target.value)}
          options={[{ value: '', label: own.whole }, ...units.map((item) => ({ value: item.id, label: `${own.unit} ${item.code}` }))]}
        />
        <TextField name="title" label={t.offers.fieldTitle} maxLength={200} required className="sm:col-span-2" />
        <TextField name="discountPercent" label={t.offers.discountPercent} type="number" min={0.01} max={95} step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} />
        {/* Follows the discount until the user types another price. */}
        <TextField key={after} name="offerPrice" label={t.offers.offerPrice} type="number" min={1} step="0.01" defaultValue={after ?? ''} />
        <TextField name="endsAt" label={t.offers.endsAt} type="date" dir="ltr" min={new Date().toISOString().slice(0, 10)} />
        <TextField name="description" label={t.offers.fieldDesc} maxLength={1000} />
        <p className="s-note sm:col-span-2">
          {own.offerNote}
          {price && after ? ` ${own.before}: ${formatMoney(price, locale)}. ${own.after}: ${formatMoney(after, locale)}.` : ''}
        </p>
        <GlassButton type="submit" disabled={create.busy} className="justify-self-start">{own.publish}</GlassButton>
      </form>
    </Modal>
  );
}

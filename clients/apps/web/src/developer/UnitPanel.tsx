import { useQuery } from '@tanstack/react-query';
import { catalog, formatMoney, VisibilityMode, type Unit } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { buttonClass, GlassButton, Notice, Pairs, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { Bell, Building2, MessageCircle } from '@yallabroker/ui/icons';
import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { AskPriceApproval, NEEDS_APPROVAL } from '../control/AskPriceApproval';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { STATUS_COLOR, STATUS_ORDER } from '../spatial/unitStatus';
import { listingCopy } from './listingCopy';
import { UnitStatusPill } from './pills';
import { projectStageCopy } from './projectStageCopy';
import { DEVELOPER_KEY, offersQuery } from './queries';
import { UnitHistoryList } from './UnitHistoryList';
import { WhatsAppDialog } from './WhatsAppDialog';

const EARLY_HOURS = [24, 48];

export function NoUnitPanel() {
  const { locale } = useLocale();
  const t = projectStageCopy[locale];
  return (
    <section className="s-card s-drop content-center">
      <span aria-hidden className="s-drop-icon"><Building2 className="size-7" /></span>
      <h2 className="s-h2">{t.pick}</h2>
      <p className="s-sub">{t.pickText}</p>
    </section>
  );
}

interface UnitPanelProps {
  unit: Unit;
  onOpenAll: () => void;
}

/** Changes what brokers ask about most: the status, the price and who sees the unit. Give it a `key` per unit and version. */
export function UnitPanel({ unit, onOpenAll }: UnitPanelProps) {
  const { locale } = useLocale();
  const t = projectStageCopy[locale];
  const c = catalogCopy[locale];
  const { can } = usePermissions();
  const [status, setStatus] = useState(unit.status);
  const [price, setPrice] = useState(String(unit.price));
  const [mode, setMode] = useState(unit.visibilityMode);
  const [sharing, setSharing] = useState(false);
  const [hours, setHours] = useState(EARLY_HOURS[0] ?? 24);
  const offer = (useQuery({ ...offersQuery, enabled: can('units.view') }).data ?? []).find((item) => item.unitId === unit.id && item.isActive);

  const newPrice = Number(price);
  const changed = status !== unit.status || newPrice !== unit.price || mode !== unit.visibilityMode;
  const save = useAction(
    async () => {
      // Each change gives the unit a new version, and the next one must carry it.
      let current = unit;
      if (newPrice !== unit.price) current = await catalog.setPrice(current, newPrice);
      if (status !== unit.status) await catalog.setUnitStatus(current, status);
      if (mode !== unit.visibilityMode)
        await catalog.setUnitVisibility(unit.id, mode, mode === VisibilityMode.PlatformVipEarlyAccess ? hours : undefined);
    },
    { done: t.saved, refresh: [DEVELOPER_KEY] },
  );
  const withOffer =
    offer?.offerPrice ??
    (offer?.discountPercent ? unit.price * (1 - offer.discountPercent / 100) : offer?.discountAmount ? unit.price - offer.discountAmount : null);

  return (
    <section className="s-card flex flex-col gap-4" aria-label={t.unit(unit.code)}>
      <PropertyPhoto src={unit.coverImageUrl} alt={t.unit(unit.code)} className="h-36 w-full rounded-panel" />
      <div className="s-hd mb-0">
        <h2 className="s-h2">{t.unit('')}<bdi dir="ltr">{unit.code}</bdi></h2>
        <UnitStatusPill status={unit.status} />
      </div>
      <Pairs
        columns={3}
        items={[
          { label: t.type, value: c.unitTypes[unit.type] },
          { label: t.area, value: `${unit.areaSqm} ${c.sqm}` },
          { label: t.floor, value: unit.floor || '–' },
        ]}
      />
      {save.code === NEEDS_APPROVAL ? <AskPriceApproval key={newPrice} unit={unit} price={newPrice} /> : save.error && <Notice tone="danger">{save.error}</Notice>}
      <div>
        <p className="s-sub mb-1.5">{t.statusTitle}</p>
        <div role="group" aria-label={t.statusTitle} className="s-choice">
          {STATUS_ORDER.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              disabled={!can('units.status.edit')}
              style={{ '--c': STATUS_COLOR[value] } as CSSProperties}
              onClick={() => setStatus(value)}
            >
              {c.unitStatus[value]}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label={t.price}
          type="number"
          min={1}
          step="any"
          dir="ltr"
          value={price}
          disabled={!can('units.price.edit')}
          onChange={(event) => setPrice(event.target.value)}
        />
        <SelectField
          label={t.who}
          value={String(mode)}
          disabled={!can('visibility.manage_mode')}
          onChange={(event) => setMode(Number(event.target.value))}
          options={Object.values(VisibilityMode).map((value) => ({ value: String(value), label: c.visibilityModes[value]?.title ?? '' }))}
        />
        {mode === VisibilityMode.PlatformVipEarlyAccess && mode !== unit.visibilityMode && (
          <SelectField
            label={t.hours}
            value={String(hours)}
            onChange={(event) => setHours(Number(event.target.value))}
            options={EARLY_HOURS.map((value) => ({ value: String(value), label: c.hours(value) }))}
          />
        )}
      </div>
      <Pairs
        items={[
          { label: t.perMetre, value: newPrice > 0 && unit.areaSqm > 0 ? formatMoney(Math.round(newPrice / unit.areaSqm), locale) : '–' },
          { label: t.offerNow, value: withOffer === null ? '–' : formatMoney(Math.round(withOffer), locale) },
        ]}
      />
      <div className="s-chips">
        <GlassButton disabled={!changed || !(newPrice > 0) || save.busy} onClick={() => save.run()}>{t.save}</GlassButton>
        <GlassButton variant="glass" onClick={onOpenAll}>{t.all}</GlassButton>
        {can('units.offers.manage') && (
          <Link to={`/portal/offers?project=${unit.projectId}&unit=${unit.id}`} className={buttonClass({ variant: 'glass' })}>{t.offer}</Link>
        )}
        {can('posts.whatsapp_broadcast') && (
          <GlassButton variant="glass" onClick={() => setSharing(true)}>
            <MessageCircle aria-hidden className="size-4" />
            {listingCopy[locale].share}
          </GlassButton>
        )}
      </div>
      <p className="s-note"><Bell aria-hidden className="mt-0.5 size-4.5 shrink-0" />{t.notify}</p>
      <div>
        <h3 className="s-h3 mb-1">{t.lastChanges}</h3>
        <UnitHistoryList unit={unit} limit={3} />
      </div>
      {sharing && <WhatsAppDialog projectId={unit.projectId} unit={unit} onClose={() => setSharing(false)} />}
    </section>
  );
}

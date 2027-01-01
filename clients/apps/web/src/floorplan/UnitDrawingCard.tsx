import { layOutPlan, resolveUrl, type FloorPlan, type MasterPlan, type UnitDrawing } from '@yallabroker/core';
import { floorPlanCopy, roomName, roomNumbers } from '@yallabroker/core/copy';
import { cn, useLocale } from '@yallabroker/ui';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { FloorCamera } from './camera';
import { FloorScene } from './FloorScene';
import './floor-plan.css';

const STEP_MS = 2400;

/** The drawing of a unit: rooms to press when it was read well, and the original beside it when this reader may see the page. */
export function UnitDrawingCard({ drawing }: { drawing: UnitDrawing }) {
  const { locale } = useLocale();
  const t = floorPlanCopy[locale];
  const { url, plan: read, width, height } = drawing;
  // Every answer of the server has a new address for the same page. The plan must not start again for that.
  const plan = useMemo(() => layOutPlan({ plan: read, width, height }), [read, width, height]);
  const [look, setLook] = useState<'drawn' | 'original'>('drawn');
  const shown = look === 'drawn' || !url ? plan : null;
  if (!plan && !url) return null;
  return (
    <section className="s-card flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="s-h2">{t.title}</h2>
        {plan && url && (
          <div role="group" aria-label={t.title} className="fp-rooms">
            {(['drawn', 'original'] as const).map((value) => <button key={value} type="button" aria-pressed={look === value} onClick={() => setLook(value)}>{t[value]}</button>)}
          </div>
        )}
      </div>
      {shown && <FloorPlanView plan={shown} />}
      {!shown && url && <OriginalDrawing url={url} drawing={drawing} />}
      {shown && <p className="text-xs text-ink-soft">{t.note}</p>}
    </section>
  );
}

/** The part of the page that shows this unit, as the developer drew it. */
function OriginalDrawing({ url, drawing: { width, height, box: [x1 = 0, y1 = 0, x2 = 1000, y2 = 1000] } }: { url: string; drawing: UnitDrawing }) {
  const { locale } = useLocale();
  const [w, h] = [(x2 - x1) / 1000, (y2 - y1) / 1000];
  const shape = (w * width) / (h * height);
  return (
    <a href={resolveUrl(url)} target="_blank" rel="noreferrer" className="fp-crop block" style={{ aspectRatio: shape, width: `min(100%, ${(shape * 620).toFixed(0)}px)` }}>
      <img src={resolveUrl(url)} alt={floorPlanCopy[locale].originalAlt} loading="lazy" style={{ width: `${100 / w}%`, left: `${(-x1 / 10) / w}%`, top: `${(-y1 / 10) / h}%` }} />
    </a>
  );
}

export function FloorPlanView({ plan }: { plan: FloorPlan }) {
  const { locale } = useLocale();
  const t = floorPlanCopy[locale];
  const id = useId();
  const view = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const names = useRef<(HTMLElement | null)[]>([]);
  const width = useRef<HTMLSpanElement>(null);
  const length = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const camera = useRef<FloorCamera>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [isRaised, setIsRaised] = useState(false);
  const [isAway, setIsAway] = useState(false);
  const [stop, setStop] = useState<number | null>(null);
  // The tour chooses for the reader while it goes on.
  const picked = stop === null ? chosen : (plan.rooms[stop]?.id ?? null);
  const room = plan.rooms.find((item) => item.id === picked) ?? null;
  const numbers = room && roomNumbers(room);

  const pick = (roomId: string | null) => {
    setStop(null);
    setChosen(roomId === picked ? null : roomId);
  };

  useEffect(() => {
    if (!view.current || !stage.current || !width.current || !length.current) return undefined;
    const parts = { view: view.current, stage: stage.current, names: names.current, width: width.current, length: length.current };
    const created = new FloorCamera(plan, parts, {
      press: (roomId) => { setStop(null); setChosen((now) => (now === roomId ? null : roomId)); },
      stray: (away) => { setIsAway(away); if (away) setStop(null); },
    });
    camera.current = created;
    return () => created.destroy();
  }, [plan]);

  useEffect(() => {
    camera.current?.show(room, isRaised);
    // The scene is drawn once; only these marks change.
    for (const part of stage.current?.querySelectorAll<SVGElement>('[data-room]') ?? []) part.classList.toggle('is-on', part.dataset.room === room?.id);
  }, [room, isRaised]);

  // The tour goes through all rooms, then shows the whole plan again.
  useEffect(() => {
    if (stop === null) return undefined;
    const timer = setTimeout(() => setStop(stop + 1 < plan.rooms.length ? stop + 1 : null), STEP_MS);
    return () => clearTimeout(timer);
  }, [plan, stop]);

  useEffect(() => {
    const button = list.current?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (!button || !list.current) return;
    const [inner, outer] = [button.getBoundingClientRect(), list.current.getBoundingClientRect()];
    list.current.scrollBy?.({ left: inner.left + inner.width / 2 - outer.left - outer.width / 2, behavior: 'smooth' });
  }, [picked]);

  return (
    <div className="flex flex-col gap-3">
      <div ref={view} className="fp-view" role="group" aria-label={t.label} onKeyDown={(event) => event.key === 'Escape' && pick(null)}>
        <div ref={stage} className={cn('fp-stage fp-flat', room && 'fp-picked')} style={{ width: plan.width, height: plan.height }}>
          <FloorScene plan={plan} id={id} />
        </div>
        <div className="fp-tags" aria-hidden>
          {plan.rooms.map((item, i) => <span key={item.id} ref={(tag) => { names.current[i] = tag; }} dir="auto" className="fp-tag">{roomName(item, locale)}</span>)}
          <span ref={width} className="fp-tag fp-size">{numbers?.width} m</span>
          <span ref={length} className="fp-tag fp-size">{numbers?.length} m</span>
        </div>
        {(room || isAway) && <button type="button" className="fp-pill fp-back" onClick={() => { setStop(null); setChosen(null); camera.current?.show(null, isRaised); }}>{t.whole}</button>}
        <div className="fp-tools">
          <button type="button" className="fp-pill is-main" onClick={() => { setChosen(null); setStop(stop === null ? 0 : null); }}>{stop === null ? t.tour : t.stop}</button>
          <button type="button" className="fp-pill" aria-pressed={isRaised} onClick={() => setIsRaised((now) => !now)}>{t.raised}</button>
        </div>
      </div>
      <div aria-live="polite" className="min-h-20 rounded-panel bg-ink/5 px-4 py-3">
        <h3 className="font-semibold">{room ? roomName(room, locale) : t.pressRoom}</h3>
        {!room && <p className="text-sm text-ink-soft">{t.pressText}</p>}
        {room && !numbers && <p className="text-sm text-ink-soft">{t.noSize}</p>}
        {numbers && (
          <dl className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {[[t.width, numbers.width, t.metre], [t.length, numbers.length, t.metre], [t.area, numbers.area, t.squareMetre]].map(([label, value, unit]) => (
              <div key={label} className="flex gap-1.5"><dt className="text-ink-soft">{label}</dt><dd className="font-semibold"><bdi>{value}</bdi> {unit}</dd></div>
            ))}
          </dl>
        )}
      </div>
      <div ref={list} role="group" aria-label={t.rooms} className="fp-rooms">
        {plan.rooms.map((item) => <button key={item.id} type="button" aria-pressed={item.id === picked} onClick={() => pick(item.id)}>{roomName(item, locale)}</button>)}
      </div>
    </div>
  );
}

/** The map of the project, with a mark on the building of this unit. */
export function MasterPlanCard({ masterPlan: { url, width, height, x, y }, building }: { masterPlan: MasterPlan; building?: string | null }) {
  const { locale } = useLocale();
  const t = floorPlanCopy[locale];
  const isMarked = x !== null && y !== null;
  return (
    <section className="s-card flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="s-h2">{t.mapTitle}</h2>
        {isMarked && building && <p className="text-sm font-semibold">{t.mapHere(building)}</p>}
      </div>
      <div className="fp-map" style={{ aspectRatio: width / height }}>
        <img src={resolveUrl(url)} alt={t.mapAlt} loading="lazy" />
        {isMarked && <span aria-hidden className="fp-pin" style={{ left: `${x / 10}%`, top: `${y / 10}%` }} />}
      </div>
    </section>
  );
}

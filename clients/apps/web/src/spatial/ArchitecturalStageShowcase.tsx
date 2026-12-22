import { catalogCopy } from '@yallabroker/core/copy';
import { cn, useLocale } from '@yallabroker/ui';
import { ChevronLeft, ChevronRight, Sparkles } from '@yallabroker/ui/icons';
import type { ReactNode } from 'react';
import { PropertyPhoto } from './PropertyPhoto';

export type StageViewId = string;
export type StageSlides = readonly [SpatialPhotoSlide, ...SpatialPhotoSlide[]];

export interface SpatialPhotoSlide {
  id: StageViewId;
  /** Left out when the company uploaded no picture; the stage then shows a neutral placeholder. */
  imageUrl?: string | null;
  alt: string;
  caption: string;
  badge?: string;
}

export interface SpatialHotspotItem {
  id: string;
  tone: 'lime' | 'lavender' | 'mint';
  label: string;
  metric: string;
  detail: string;
  actionLabel: string;
  onAction: () => void;
  icon: ReactNode;
}

export interface ArchitecturalStageShowcaseProps {
  slides: StageSlides;
  activeView: StageViewId;
  onChangeView: (view: StageViewId) => void;
  hotspots: [SpatialHotspotItem, SpatialHotspotItem, SpatialHotspotItem];
  activeHotspotId: string | null;
  onSelectHotspot: (id: string | null) => void;
  prevLabel: string;
  nextLabel: string;
  heightClass?: string;
}

/** Balanced architectural focal coordinates across the luxury photography stage. */
const HOTSPOT_COORDS: ReadonlyArray<{ left: string; top: string }> = [
  { left: '66%', top: '32%' }, // Upper warm architectural terrace -> Lime pin
  { left: '28%', top: '54%' }, // Mid glass living entrance -> Lavender pin
  { left: '74%', top: '66%' }, // Lower luminous infinity pool deck -> Mint pin
];

const HOTSPOT_STYLES = {
  lime: {
    ring: 'bg-[#F0FBB9]/70',
    core: 'bg-[#F0FBB9] text-[#14180F] shadow-[0_10px_28px_rgba(240,251,185,0.85)]',
    badge: 'bg-[#F0FBB9] text-[#14180F]',
  },
  lavender: {
    ring: 'bg-[#DBD5FB]/70',
    core: 'bg-[#DBD5FB] text-[#1C1347] shadow-[0_10px_28px_rgba(219,213,251,0.85)]',
    badge: 'bg-[#E5E1FA] text-[#1C1347]',
  },
  mint: {
    ring: 'bg-[#8FF9D1]/70',
    core: 'bg-[#8FF9D1] text-[#002C14] shadow-[0_10px_28px_rgba(143,249,209,0.85)]',
    badge: 'bg-[#BEF9E3] text-[#002C14]',
  },
} as const;

/**
 * Luminous real-photography architectural showcase stage replacing WebGL 3D.
 * Displays bright, warm-lit real estate photography with smooth crossfades,
 * interactive glowing spatial telemetry pins, and crisp glass gallery controls.
 */
export function ArchitecturalStageShowcase({
  slides,
  activeView,
  onChangeView,
  hotspots,
  activeHotspotId,
  onSelectHotspot,
  prevLabel,
  nextLabel,
  heightClass = 'h-[370px] sm:h-[450px] xl:h-[520px]',
}: ArchitecturalStageShowcaseProps) {
  const { locale } = useLocale();
  const activeIdx = Math.max(
    0,
    slides.findIndex((s) => s.id === activeView),
  );
  const currentSlide = slides[activeIdx] ?? slides[0];
  const activeHotspot = hotspots.find((h) => h.id === activeHotspotId) ?? null;

  const stepSlide = (delta: -1 | 1) => {
    const nextIdx = (activeIdx + delta + slides.length) % slides.length;
    const next = slides[nextIdx];
    if (next) onChangeView(next.id);
  };

  return (
    <div
      className={cn(
        'group/stage relative w-full overflow-hidden rounded-[28px] border border-white/80 bg-surface shadow-[0_24px_60px_-24px_rgba(17,19,24,0.18)] select-none dark:border-white/10',
        heightClass,
      )}
    >
      {/* Crossfading bright architectural photography stack */}
      {slides.map((slide) => {
        const isCurrent = slide.id === currentSlide.id;
        return (
          <PropertyPhoto
            key={slide.id}
            src={slide.imageUrl}
            alt={slide.alt}
            loading={isCurrent ? 'eager' : 'lazy'}
            className={cn(
              'absolute inset-0 size-full transition-all duration-700 ease-out motion-reduce:transition-none',
              isCurrent ? 'scale-100 opacity-100' : 'pointer-events-none scale-[1.03] opacity-0',
            )}
          />
        );
      })}

      {/* Luminous warm daylight rim + soft bottom scrim ONLY behind controls (keeps photo bright!) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/38 via-transparent to-white/10"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/45"
      />

      {/* Top-start live luminous badge */}
      {currentSlide.badge && (
        <div className="absolute start-4 top-4 z-10 inline-flex items-center gap-2 rounded-full border border-white/60 bg-white/85 px-3.5 py-1.5 text-[11px] font-extrabold text-[#111318] shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-[#171B24]/85 dark:text-[#F3F5F8]">
          <span aria-hidden className="size-2 rounded-full bg-[#65FAC3] ring-2 ring-[#BEF9E3]" />
          <span>{currentSlide.badge}</span>
        </div>
      )}

      {/* Interactive glowing architectural telemetry hotspots */}
      {hotspots.map((spot, idx) => {
        const style = HOTSPOT_STYLES[spot.tone];
        const coords = HOTSPOT_COORDS[idx] ?? { left: '50%', top: '50%' };
        const isActive = activeHotspotId === spot.id;
        return (
          <button
            key={spot.id}
            type="button"
            aria-label={`${spot.label}: ${spot.metric}`}
            aria-pressed={isActive}
            onClick={() => onSelectHotspot(isActive ? null : spot.id)}
            style={{ left: coords.left, top: coords.top, transform: 'translate(-50%, -50%)' }}
            className="group absolute z-10 cursor-pointer focus-visible:outline-none"
          >
            <span
              aria-hidden
              className={`spatial-hotspot-ring absolute -inset-2.5 rounded-full ${style.ring}`}
            />
            <span
              className={cn(
                'relative grid size-11 place-items-center rounded-full border-2 border-white/95 transition-transform duration-200 group-hover:scale-110',
                style.core,
                isActive && 'scale-110 ring-2 ring-white',
              )}
            >
              {spot.icon}
            </span>
          </button>
        );
      })}

      {/* Floating telemetry popover when a pin is clicked */}
      {activeHotspot && (
        <div
          role="dialog"
          aria-label={activeHotspot.label}
          className="yb-glass-card absolute inset-x-4 bottom-18 z-20 mx-auto flex max-w-sm flex-col gap-2.5 bg-surface/96 p-4 shadow-2xl sm:inset-x-auto sm:end-4 sm:bottom-18"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${HOTSPOT_STYLES[activeHotspot.tone].badge}`}
            >
              <Sparkles aria-hidden className="size-3" />
              {activeHotspot.label}
            </span>
            <button
              type="button"
              onClick={() => onSelectHotspot(null)}
              className="grid size-6 cursor-pointer place-items-center rounded-full text-xs font-bold text-ink-soft hover:bg-surface-muted hover:text-ink"
              aria-label={catalogCopy[locale].close}
            >
              ×
            </button>
          </div>
          <p className="text-xl font-extrabold tracking-tight tabular-nums text-ink">
            {activeHotspot.metric}
          </p>
          <p className="text-xs leading-relaxed text-ink-soft">{activeHotspot.detail}</p>
          <button
            type="button"
            onClick={activeHotspot.onAction}
            className="mt-1 inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-surface transition-opacity hover:opacity-90"
          >
            {activeHotspot.actionLabel}
          </button>
        </div>
      )}

      {/* Bottom floating luminous caption & real photo gallery controls */}
      <div className="absolute inset-x-4 bottom-3.5 z-10 flex items-center justify-between gap-3">
        <div className="min-w-0 rounded-full border border-white/55 bg-white/85 px-4 py-1.5 text-xs font-bold text-[#111318] shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-[#171B24]/85 dark:text-[#F3F5F8]">
          <span className="block truncate">{currentSlide.caption}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/55 bg-white/85 p-1 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-[#171B24]/85">
          <button
            type="button"
            aria-label={prevLabel}
            onClick={() => stepSlide(-1)}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-[#111318] transition-colors hover:bg-black/8 dark:text-[#F3F5F8] dark:hover:bg-white/12"
          >
            <ChevronLeft aria-hidden className="size-4 rtl:rotate-180" />
          </button>
          <div className="flex items-center gap-1 px-1">
            {slides.map((slide) => {
              const active = slide.id === currentSlide.id;
              return (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={slide.caption}
                  aria-current={active ? 'true' : undefined}
                  onClick={() => onChangeView(slide.id)}
                  className={cn(
                    'h-2 cursor-pointer rounded-full transition-all',
                    active ? 'w-5 bg-[#111318] dark:bg-[#BEF9E3]' : 'w-2 bg-[#111318]/28 dark:bg-white/30',
                  )}
                />
              );
            })}
          </div>
          <button
            type="button"
            aria-label={nextLabel}
            onClick={() => stepSlide(1)}
            className="grid size-7 cursor-pointer place-items-center rounded-full text-[#111318] transition-colors hover:bg-black/8 dark:text-[#F3F5F8] dark:hover:bg-white/12"
          >
            <ChevronRight aria-hidden className="size-4 rtl:rotate-180" />
          </button>
        </div>
      </div>
    </div>
  );
}

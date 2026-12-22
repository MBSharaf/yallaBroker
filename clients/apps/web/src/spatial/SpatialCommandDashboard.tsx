import { initialsOf, resolveUrl } from '@yallabroker/core';
import {
  cn,
  GlassSwitch,
  useLocale,
  VerticalPillGauge,
} from '@yallabroker/ui';
import { SlidersHorizontal, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  ArchitecturalStageShowcase,
  type SpatialHotspotItem,
  type StageSlides,
  type StageViewId,
} from './ArchitecturalStageShowcase';

export interface SpatialProjectCardItem {
  id: string;
  title: string;
  subtitle: string;
  imageUrl?: string | null;
  accent: 'sky' | 'stone' | 'mint' | 'lavender';
  /** Shows a switch on the card. Leave it out when there is nothing to switch. */
  toggle?: { active: boolean; onChange: (checked: boolean) => void };
  onOpen: () => void;
}

export interface SpatialFrostedControlItem {
  id: string;
  title: string;
  subtitle: string;
  metricLabel: string;
  gaugeValue: number;
  gaugeTone: 'mint' | 'lavender';
  primaryAction: { label: string; icon: ReactNode; onClick: () => void };
  secondaryAction: { label: string; icon: ReactNode; onClick: () => void };
}

export interface SpatialMemberAvatar {
  id: string;
  name: string;
  role?: string;
}

export interface SpatialTimelineEvent {
  id: string;
  timeLabel: string;
  title: string;
  detail: string;
  href?: string;
  highlighted?: boolean;
}

export interface SpatialCommandDashboardProps {
  /** Top-center hero heading & location/status subtitle above the stage */
  stageTitle: string;
  stageSubtitle: string;
  floorTabs: ReadonlyArray<{ id: StageViewId; label: string }>;
  stageSlides: StageSlides;

  /** Left floating column: Top white cards */
  topSectionLabel: string;
  topSectionCount: number;
  topSectionActionHref?: string;
  projectCards: SpatialProjectCardItem[];

  /** Left floating column: Bottom luminous frosted cards + vertical gauges */
  bottomSectionLabel: string;
  bottomSectionCount: number;
  bottomSectionActionHref?: string;
  frostedControls: SpatialFrostedControlItem[];

  /** 3 interactive glowing hotspots on the architectural showcase */
  hotspots: [SpatialHotspotItem, SpatialHotspotItem, SpatialHotspotItem];

  /** Right pure-white Inspector Rail */
  inspectorEyebrow: string;
  inspectorTitle: string;
  inspectorBadge?: ReactNode;
  membersLabel: string;
  members: SpatialMemberAvatar[];
  extraMembersCount?: number;
  membersHref?: string;
  activityLabel: string;
  timelineEvents: SpatialTimelineEvent[];
  emptyTimelineText: string;

  /** Optional quick strip & live detail panels beneath the studio stage */
  quickLinks?: ReactNode;
  belowFold?: ReactNode;
}

const THUMB_GRADIENTS = {
  sky: 'from-[#93C5FD]/80 via-[#BFDDF7] to-[#E2E8F0]',
  stone: 'from-[#C9CDD5] via-[#E3E5EA] to-[#F3F4F6]',
  mint: 'from-[#8FF9D1] via-[#C6FBE7] to-[#EFFDF7]',
  lavender: 'from-[#C8BFFA] via-[#E5E1FA] to-[#F6F4FE]',
} as const;

const AVATAR_TONES = [
  'bg-[#E5E1FA] text-[#1C1347]',
  'bg-[#BEF9E3] text-[#002C14]',
  'bg-[#F0FBB9] text-[#14180F]',
  'bg-[#E6E7EA] text-[#111318]',
] as const;

function buildWeekDays(locale: 'ar' | 'en') {
  const now = new Date();
  const days: Array<{ key: string; dayNum: number; weekday: string; isToday: boolean }> = [];
  const weekdayFmt = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    weekday: 'short',
  });
  for (let offset = -3; offset <= 3; offset++) {
    const d = new Date(now);
    d.setDate(now.getDate() + offset);
    days.push({
      key: d.toISOString().slice(0, 10),
      dayNum: d.getDate(),
      weekday: weekdayFmt.format(d),
      isToday: offset === 0,
    });
  }
  const monthLabel = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'long',
    day: '2-digit',
    year: 'numeric',
  }).format(now);
  return { days, monthLabel };
}

/**
 * Spatial Architectural Studio Command Dashboard with bright real architectural photography,
 * luminous frosted glass controls + Mint/Lavender vertical gauges, and pure-white Right Inspector Rail.
 */
export function SpatialCommandDashboard({
  stageTitle,
  stageSubtitle,
  floorTabs,
  stageSlides,
  topSectionLabel,
  topSectionCount,
  topSectionActionHref,
  projectCards,
  bottomSectionLabel,
  bottomSectionCount,
  bottomSectionActionHref,
  frostedControls,
  hotspots,
  inspectorEyebrow,
  inspectorTitle,
  inspectorBadge,
  membersLabel,
  members,
  extraMembersCount = 0,
  membersHref,
  activityLabel,
  timelineEvents,
  emptyTimelineText,
  quickLinks,
  belowFold,
}: SpatialCommandDashboardProps) {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const [chosenView, setActiveView] = useState<StageViewId | null>(null);
  // Slides can arrive after the first render, so fall back to the first one until the user picks.
  const activeView = stageSlides.find((slide) => slide.id === chosenView)?.id ?? stageSlides[0].id;
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null);
  const { days, monthLabel } = buildWeekDays(locale);
  const [selectedDayKey, setSelectedDayKey] = useState<string>(
    days.find((d) => d.isToday)?.key ?? days[3]?.key ?? '',
  );

  return (
    <div className="grid min-h-[calc(100dvh-6.5rem)] grid-cols-1 xl:grid-cols-[minmax(0,1fr)_372px]">
      {/* LEFT + CENTER ARCHITECTURAL STAGE */}
      <div className="flex min-w-0 flex-col gap-6 px-4 pb-10 pt-2 sm:px-6 lg:px-8">
        {/* Stage Header Row: Title + Luminous Mint View Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 lg:ps-[296px]">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
              {stageTitle}
            </h1>
            <p className="mt-0.5 text-xs font-medium text-ink-soft">{stageSubtitle}</p>
          </div>

          {floorTabs.length > 0 && (
            <div
              role="tablist"
              aria-label={ar ? 'معرض صور المشروع' : 'Architectural views'}
              className="flex flex-wrap items-center gap-2"
            >
              {floorTabs.map((tab) => {
                const active = activeView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveView(tab.id)}
                    className={cn(
                      'cursor-pointer rounded-full px-4 py-2 text-xs font-bold transition-all',
                      active
                        ? 'spatial-pill-mint shadow-[0_6px_18px_-8px_rgba(0,44,20,0.28)]'
                        : 'border border-hairline bg-surface text-ink-soft shadow-xs hover:text-ink',
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Floating Left Rail + Luminous Architectural Photo Showcase */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[276px_minmax(0,1fr)]">
          {/* Left Floating Control Stack */}
          <aside aria-label={topSectionLabel} className="flex flex-col gap-6">
            {/* Top White Floating Cards with real project photography thumbnails */}
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between px-1">
                <p className="flex items-center gap-2 text-xs font-bold text-ink">
                  <span>{topSectionLabel}</span>
                  <span className="font-semibold text-ink-muted tabular-nums">
                    {topSectionCount}
                  </span>
                </p>
                {topSectionActionHref ? (
                  <Link
                    to={topSectionActionHref}
                    aria-label={topSectionLabel}
                    className="grid size-7 place-items-center rounded-full text-ink-soft transition-colors hover:bg-surface hover:text-ink"
                  >
                    <SlidersHorizontal aria-hidden className="size-3.5" />
                  </Link>
                ) : (
                  <SlidersHorizontal aria-hidden className="size-3.5 text-ink-muted" />
                )}
              </div>

              <div className="flex flex-col gap-2.5">
                {projectCards.map((card) => (
                  <div
                    key={card.id}
                    className="flex items-center gap-3 rounded-[22px] border border-hairline bg-surface p-2.5 shadow-[0_10px_28px_-14px_rgba(17,19,24,0.08)] transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <button
                      type="button"
                      onClick={card.onOpen}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-start"
                    >
                      {card.imageUrl ? (
                        <img
                          src={resolveUrl(card.imageUrl)}
                          alt={card.title}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="size-12 shrink-0 rounded-[14px] object-cover shadow-xs ring-1 ring-black/5"
                        />
                      ) : (
                        <span
                          aria-hidden
                          className={cn(
                            'relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-[14px] bg-linear-to-br',
                            THUMB_GRADIENTS[card.accent],
                          )}
                        >
                          <span className="h-5 w-7 rounded-sm bg-white/80 shadow-xs" />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-ink">
                          {card.title}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] font-medium text-ink-muted tabular-nums">
                          {card.subtitle}
                        </span>
                      </span>
                    </button>
                    {card.toggle && (
                      <GlassSwitch
                        aria-label={card.title}
                        checked={card.toggle.active}
                        onCheckedChange={card.toggle.onChange}
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Bottom Luminous Frosted Cards + Vertical Pill Gauges */}
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between px-1">
                <p className="flex items-center gap-2 text-xs font-bold text-ink">
                  <span>{bottomSectionLabel}</span>
                  <span className="font-semibold text-ink-muted tabular-nums">
                    {bottomSectionCount}
                  </span>
                </p>
                {bottomSectionActionHref ? (
                  <Link
                    to={bottomSectionActionHref}
                    aria-label={bottomSectionLabel}
                    className="grid size-7 place-items-center rounded-full text-ink-soft transition-colors hover:bg-surface hover:text-ink"
                  >
                    <SlidersHorizontal aria-hidden className="size-3.5" />
                  </Link>
                ) : (
                  <SlidersHorizontal aria-hidden className="size-3.5 text-ink-muted" />
                )}
              </div>

              <div className="flex flex-col gap-3">
                {frostedControls.map((ctrl) => (
                  <div key={ctrl.id} className="flex items-stretch gap-2.5">
                    <div className="spatial-frosted-card flex min-w-0 flex-1 flex-col justify-between p-4">
                      <div>
                        <p className="truncate text-xs font-extrabold text-ink">{ctrl.title}</p>
                        <p className="mt-0.5 truncate text-[11px] font-medium text-ink-soft tabular-nums">
                          {ctrl.subtitle}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={ctrl.primaryAction.onClick}
                            title={ctrl.primaryAction.label}
                            aria-label={ctrl.primaryAction.label}
                            className="grid size-8 cursor-pointer place-items-center rounded-full border border-hairline bg-surface text-ink shadow-xs transition-transform hover:scale-105"
                          >
                            {ctrl.primaryAction.icon}
                          </button>
                          <button
                            type="button"
                            onClick={ctrl.secondaryAction.onClick}
                            title={ctrl.secondaryAction.label}
                            aria-label={ctrl.secondaryAction.label}
                            className="grid size-8 cursor-pointer place-items-center rounded-full bg-surface-muted text-ink transition-colors hover:bg-mint-tint hover:text-mint-ink"
                          >
                            {ctrl.secondaryAction.icon}
                          </button>
                        </div>
                        <span className="truncate rounded-full bg-surface-muted px-2.5 py-1 text-[10px] font-bold text-ink tabular-nums">
                          {ctrl.metricLabel}
                        </span>
                      </div>
                    </div>

                    <VerticalPillGauge
                      value={ctrl.gaugeValue}
                      tone={ctrl.gaugeTone}
                      label={ctrl.title}
                      onClick={ctrl.primaryAction.onClick}
                    />
                  </div>
                ))}
              </div>
            </section>
          </aside>

          {/* Center Luminous Architectural Real-Photo Stage */}
          <div className="relative min-w-0">
            <ArchitecturalStageShowcase
              slides={stageSlides}
              activeView={activeView}
              onChangeView={setActiveView}
              hotspots={hotspots}
              activeHotspotId={activeHotspotId}
              onSelectHotspot={setActiveHotspotId}
              prevLabel={ar ? 'الصورة السابقة' : 'Previous view'}
              nextLabel={ar ? 'الصورة التالية' : 'Next view'}
            />
          </div>
        </div>

        {/* Optional Quick Module Pill Strip */}
        {quickLinks && <div className="flex flex-wrap items-center gap-2">{quickLinks}</div>}

        {/* Optional Live Operational Tables Below the Fold */}
        {belowFold && <div className="flex flex-col gap-6">{belowFold}</div>}
      </div>

      {/* RIGHT PURE-WHITE INSPECTOR RAIL */}
      <aside aria-label={inspectorTitle} className="flex flex-col gap-7 border-t border-hairline/70 bg-surface px-5 py-6 sm:px-7 xl:border-s xl:border-t-0">
        {/* Two-line contrasting editorial heading */}
        <div className="flex flex-col gap-2">
          <div className="leading-tight">
            <p className="text-[22px] font-normal tracking-tight text-ink-soft">
              {inspectorEyebrow}
            </p>
            <h2 className="text-[24px] font-extrabold tracking-tight text-ink">
              {inspectorTitle}
            </h2>
          </div>
          {inspectorBadge && <div className="mt-1 flex flex-wrap items-center gap-2">{inspectorBadge}</div>}
        </div>

        {/* Team Members Avatar Row + Luminous Mint +N Chip */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-ink">{membersLabel}</h3>
            {membersHref && (
              <Link
                to={membersHref}
                className="text-[11px] font-semibold text-ink-soft transition-colors hover:text-ink"
              >
                {ar ? 'إدارة الفريق' : 'Manage'}
              </Link>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {members.slice(0, 4).map((member, idx) => (
              <div
                key={member.id}
                title={member.role ? `${member.name} · ${member.role}` : member.name}
                className={cn(
                  'grid size-10 place-items-center rounded-full text-xs font-extrabold ring-2 ring-surface shadow-xs',
                  AVATAR_TONES[idx % AVATAR_TONES.length],
                )}
              >
                {initialsOf(member.name)}
              </div>
            ))}
            {membersHref ? (
              <Link
                to={membersHref}
                aria-label={ar ? 'عرض كامل الفريق' : 'View all team members'}
                className="spatial-pill-mint grid size-10 place-items-center rounded-full text-xs font-extrabold shadow-xs transition-transform hover:scale-105"
              >
                {extraMembersCount > 0 ? `+${extraMembersCount}` : <Users aria-hidden className="size-4" />}
              </Link>
            ) : extraMembersCount > 0 ? (
              <span className="spatial-pill-mint grid size-10 place-items-center rounded-full text-xs font-extrabold">
                +{extraMembersCount}
              </span>
            ) : null}
          </div>
        </section>

        {/* Activity + Interactive 7-Day Week Strip Calendar */}
        <section className="flex flex-col gap-4">
          <div>
            <h3 className="text-xs font-bold text-ink">{activityLabel}</h3>
            <p className="mt-0.5 text-[11px] font-medium text-ink-muted">{monthLabel}</p>
          </div>

          <div
            role="tablist"
            aria-label={ar ? 'تقويم الأسبوع' : 'Week calendar'}
            className="grid grid-cols-7 gap-1"
          >
            {days.map((day) => {
              const selected = day.key === selectedDayKey;
              return (
                <button
                  key={day.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSelectedDayKey(day.key)}
                  className={cn(
                    'flex cursor-pointer flex-col items-center gap-1 rounded-2xl py-2 text-center transition-all',
                    selected
                      ? 'bg-surface shadow-[0_8px_22px_-6px_rgba(17,19,24,0.14)] ring-1 ring-hairline'
                      : 'hover:bg-surface-muted/70',
                  )}
                >
                  <span
                    className={cn(
                      'text-xs font-bold tabular-nums',
                      selected ? 'text-ink' : 'text-ink-soft',
                    )}
                  >
                    {day.dayNum}
                  </span>
                  <span className="text-[10px] font-medium text-ink-muted">{day.weekday}</span>
                  <span
                    aria-hidden
                    className={cn(
                      'size-1.5 rounded-full transition-colors',
                      selected ? 'bg-[#65FAC3]' : 'bg-transparent',
                    )}
                  />
                </button>
              );
            })}
          </div>

          {/* Vertical Activity Timeline */}
          {timelineEvents.length === 0 ? (
            <div className="rounded-[20px] bg-surface-muted p-5 text-center text-xs font-medium text-ink-soft">
              {emptyTimelineText}
            </div>
          ) : (
            <ol className="mt-1 flex flex-col gap-4">
              {timelineEvents.map((evt, index) => {
                const isActive = evt.highlighted ?? index === 0;
                const cardBody = (
                  <div
                    className={cn(
                      'relative flex-1 rounded-[18px] px-4 py-3.5 transition-transform duration-150 hover:-translate-y-0.5',
                      isActive
                        ? 'spatial-hatched-lavender shadow-[0_8px_22px_-10px_rgba(139,123,247,0.35)]'
                        : 'bg-surface-muted text-ink',
                    )}
                  >
                    <p className="text-xs font-extrabold">{evt.title}</p>
                    <p
                      className={cn(
                        'mt-0.5 text-[11px] leading-snug wrap-anywhere',
                        isActive ? 'opacity-80' : 'text-ink-soft',
                      )}
                    >
                      {evt.detail}
                    </p>
                    {isActive && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute -bottom-[5px] -start-3 flex items-center"
                      >
                        <span className="size-2.5 rounded-full bg-ink ring-2 ring-surface" />
                      </span>
                    )}
                  </div>
                );

                return (
                  <li key={evt.id} className="flex items-start gap-3">
                    <span className="w-11 shrink-0 pt-2 text-[11px] font-bold text-ink-muted tabular-nums">
                      {evt.timeLabel}
                    </span>
                    {evt.href ? (
                      <Link to={evt.href} className="min-w-0 flex-1">
                        {cardBody}
                      </Link>
                    ) : (
                      cardBody
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </aside>
    </div>
  );
}

import { Mic, Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useTheme } from '../locale/ThemeProvider';

/**
 * Exact Moon / Sun segmented pill toggle from the top-right rail of the reference design.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  return (
    <div
      role="group"
      aria-label="Theme mode"
      className={cn(
        'inline-flex items-center rounded-full bg-surface-muted p-1 border border-hairline',
        className,
      )}
    >
      <button
        type="button"
        aria-label="Dark mode"
        aria-pressed={theme === 'dark'}
        onClick={() => setTheme('dark')}
        className={cn(
          'grid size-8 cursor-pointer place-items-center rounded-full transition-all',
          theme === 'dark'
            ? 'bg-surface text-ink shadow-sm'
            : 'text-ink-muted hover:text-ink',
        )}
      >
        <Moon aria-hidden className="size-3.5" />
      </button>
      <button
        type="button"
        aria-label="Light mode"
        aria-pressed={theme === 'light'}
        onClick={() => setTheme('light')}
        className={cn(
          'grid size-8 cursor-pointer place-items-center rounded-full transition-all',
          theme === 'light'
            ? 'bg-surface text-ink shadow-sm'
            : 'text-ink-muted hover:text-ink',
        )}
      >
        <Sun aria-hidden className="size-3.5" />
      </button>
    </div>
  );
}

export interface VerticalPillGaugeProps {
  /** 0 - 100 percentage */
  value: number;
  tone: 'mint' | 'lavender';
  label: string;
  onClick?: () => void;
  className?: string;
}

const GAUGE_FILL = {
  mint: 'bg-gradient-to-t from-[#65FAC3] via-[#9CF6D3] to-[#BEF9E3]/70',
  lavender: 'bg-gradient-to-t from-[#C7BBFB] via-[#DBD5FB] to-[#E9E6F9]/75',
} as const;

/**
 * Signature floating vertical progress pill (`60%` Mint / `45%` Lavender) beside the frosted cards in the reference.
 */
export function VerticalPillGauge({
  value,
  tone,
  label,
  onClick,
  className,
}: VerticalPillGaugeProps) {
  const clamped = Math.max(8, Math.min(100, Math.round(value)));
  const content = (
    <>
      <span className="relative z-10 text-xs font-bold tabular-nums text-[#111318] dark:text-[#F3F5F8]">
        {Math.round(value)}%
      </span>
      <div
        aria-hidden
        className={cn(
          'absolute inset-x-1 bottom-1 rounded-[18px] transition-all duration-700 ease-out',
          GAUGE_FILL[tone],
        )}
        style={{ height: `calc(${clamped}% - 6px)` }}
      />
    </>
  );

  const shared = cn(
    'relative flex h-[112px] w-[54px] shrink-0 flex-col items-center justify-start overflow-hidden rounded-[22px] bg-surface pt-3 shadow-[0_10px_28px_-10px_rgba(17,19,24,0.12)] border border-hairline',
    onClick && 'cursor-pointer transition-transform hover:-translate-y-0.5',
    className,
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-label={`${label}: ${Math.round(value)}%`} className={shared}>
        {content}
      </button>
    );
  }

  return (
    <div role="img" aria-label={`${label}: ${Math.round(value)}%`} className={shared}>
      {content}
    </div>
  );
}

export interface VoiceCommandPillProps {
  placeholder: string;
  onClick: () => void;
  rightSlot?: ReactNode;
  className?: string;
}

const WAVE_HEIGHTS = [8, 15, 11, 18, 12, 16, 9, 14, 7] as const;

/**
 * Center top-bar animated voice waveform command pill matching the reference header pill.
 */
export function VoiceCommandPill({
  placeholder,
  onClick,
  rightSlot,
  className,
}: VoiceCommandPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group flex h-11 min-w-0 max-w-xs flex-1 cursor-pointer items-center gap-3 rounded-full bg-[#E4E5E9]/90 px-4 text-start transition-all hover:bg-[#DBDCE2] dark:bg-white/10 dark:hover:bg-white/15',
        className,
      )}
    >
      <span aria-hidden className="flex h-5 items-center gap-[2.5px]">
        {WAVE_HEIGHTS.map((h, i) => (
          <span
            key={i}
            className="spatial-wave-bar w-[2px] rounded-full bg-ink-muted/75 group-hover:bg-ink"
            style={{ height: `${h}px`, animationDelay: `${i * 110}ms` }}
          />
        ))}
      </span>
      <span className="truncate text-xs font-medium text-ink-soft group-hover:text-ink">
        {placeholder}
      </span>
      <span className="ms-auto grid size-7 shrink-0 place-items-center rounded-full bg-surface text-ink-soft shadow-xs">
        {rightSlot ?? <Mic aria-hidden className="size-3.5" />}
      </span>
    </button>
  );
}

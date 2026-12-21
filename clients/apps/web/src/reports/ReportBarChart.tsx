import { cn } from '@yallabroker/ui';

export interface BarChartDatum {
  id: string;
  label: string;
  value: number;
  sublabel?: string;
  tone?: 'emerald' | 'gold' | 'slate' | 'danger';
}

const BAR_TONE_CLASS = {
  emerald: 'bg-emerald-600 dark:bg-emerald-500',
  gold: 'bg-amber-500 dark:bg-amber-400',
  slate: 'bg-slate-500 dark:bg-slate-400',
  danger: 'bg-rose-500 dark:bg-rose-400',
} as const;

interface ReportBarChartProps {
  items: readonly BarChartDatum[];
  emptyMessage: string;
  ariaLabel: string;
}

export function ReportBarChart({ items, emptyMessage, ariaLabel }: ReportBarChartProps) {
  if (items.length === 0) {
    return <p className="py-6 text-center text-sm text-ink-soft">{emptyMessage}</p>;
  }

  const maxValue = Math.max(...items.map((i) => i.value), 1);

  return (
    <div role="img" aria-label={ariaLabel} className="space-y-3">
      {items.map((item) => {
        const widthPct = Math.max(4, Math.round((item.value / maxValue) * 100));
        return (
          <div key={item.id} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-semibold text-ink">{item.label}</span>
              <span className="shrink-0 font-mono font-bold text-ink">
                {item.value.toLocaleString()}
                {item.sublabel ? (
                  <span className="ms-1.5 font-sans font-normal text-ink-soft">
                    ({item.sublabel})
                  </span>
                ) : null}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-hairline/60">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  BAR_TONE_CLASS[item.tone ?? 'emerald'],
                )}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

import type { Icon } from '../icons';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { RollingNumber } from './RollingNumber';

export interface StatCardProps {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: Icon;
  /** The tinted card of a row, for its main figure. */
  hero?: boolean;
}

export function StatCard({ label, value, note, icon: Icon, hero = false }: StatCardProps) {
  return (
    <div className={cn('s-card', hero && 's-deep')}>
      <div className="flex items-start justify-between gap-3">
        <p className="s-big"><RollingNumber>{value}</RollingNumber></p>
        {Icon && (
          <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl text-ink', hero ? 'bg-surface/70' : 'bg-surface-muted')}>
            <Icon aria-hidden className="size-4.5" />
          </span>
        )}
      </div>
      <p className="s-sub">{label}</p>
      {note && <p className="mt-1.5 text-xs text-ink-soft">{note}</p>}
    </div>
  );
}

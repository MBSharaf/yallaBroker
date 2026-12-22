import { useId } from 'react';
import { cn } from '../lib/cn';

/** The app's sign: two towers on a mint tile. */
export function BrandMark({ className }: { className?: string }) {
  const gradId = useId();
  return (
    <svg aria-hidden viewBox="0 0 40 40" className={cn('size-9 shrink-0', className)}>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#D9FFF0" />
          <stop offset="1" stopColor="#65FAC3" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="13" fill={`url(#${gradId})`} />
      <path d="M10 29V17l8-5v17zM20 29V9l10 6v14z" fill="#111318" />
      <path d="M13 19h2M13 23h2M23 16h3M23 20h3M23 24h3" stroke="#8FF9D1" strokeWidth="2" />
    </svg>
  );
}

export interface BrandLockupProps {
  name: string;
  tagline?: string;
}

export function BrandLockup({ name, tagline }: BrandLockupProps) {
  return (
    <span className="flex items-center gap-3">
      <BrandMark />
      <span className="flex flex-col leading-tight">
        <span className="text-[17px] font-bold tracking-tight text-ink">{name}</span>
        {tagline && <span className="text-xs font-medium text-ink-soft">{tagline}</span>}
      </span>
    </span>
  );
}

import { useId } from 'react';
import { cn } from '../lib/cn';

/** Minimalist Spatial Architectural monogram tile (Obsidian + Luminous Mint isometric roof/prism). */
export function BrandMark({ className }: { className?: string }) {
  const gradId = useId();
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-[14px] bg-[#111318] shadow-[0_8px_20px_-8px_rgba(17,19,24,0.45)] dark:bg-[#1E2330]',
        className,
      )}
    >
      <svg viewBox="0 0 40 40" className="size-6">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#BEF9E3" />
            <stop offset="55%" stopColor="#65FAC3" />
            <stop offset="100%" stopColor="#DBD5FB" />
          </linearGradient>
        </defs>
        <path
          d="M7 17.5 20 8l13 9.5v13.5a2 2 0 0 1-2 2h-6.5V22.5h-9V33H9a2 2 0 0 1-2-2V17.5Z"
          fill={`url(#${gradId})`}
        />
        <path
          d="M20 8 33 17.5 20 23 7 17.5 20 8Z"
          fill="#FFFFFF"
          fillOpacity="0.28"
        />
      </svg>
    </span>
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
        {tagline && <span className="text-[11px] font-medium text-ink-muted">{tagline}</span>}
      </span>
    </span>
  );
}

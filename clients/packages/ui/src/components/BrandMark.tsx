import { useId } from 'react';

const PIECES = [
  '4,12 22,0 50,15 78,0 96,12 50,38',
  '0,17 47,45 47,99 26,87 26,55 0,41',
  '100,17 53,45 53,99 74,87 74,55 100,41',
];

/** Cut-glass facets laid over the pieces: lit ones in white, shaded ones in deep emerald. */
const FACETS: { points: string; tint: 'lit' | 'shaded'; opacity: number }[] = [
  { points: '4,12 22,0 26,14', tint: 'lit', opacity: 0.5 },
  { points: '22,0 50,15 26,14', tint: 'lit', opacity: 0.25 },
  { points: '78,0 96,12 74,14', tint: 'lit', opacity: 0.4 },
  { points: '26,14 50,15 50,38', tint: 'shaded', opacity: 0.1 },
  { points: '74,14 50,15 50,38', tint: 'lit', opacity: 0.2 },
  { points: '0,17 26,36 0,41', tint: 'lit', opacity: 0.35 },
  { points: '0,17 47,45 26,36', tint: 'lit', opacity: 0.12 },
  { points: '26,55 47,45 40,78', tint: 'lit', opacity: 0.2 },
  { points: '26,87 40,78 47,99', tint: 'shaded', opacity: 0.25 },
  { points: '47,45 47,99 40,78', tint: 'shaded', opacity: 0.14 },
  { points: '100,17 74,36 100,41', tint: 'lit', opacity: 0.2 },
  { points: '100,17 53,45 74,36', tint: 'lit', opacity: 0.4 },
  { points: '74,87 60,78 53,99', tint: 'shaded', opacity: 0.25 },
  { points: '53,45 53,99 60,78', tint: 'lit', opacity: 0.18 },
];

const TINT = { lit: '#FFFFFF', shaded: '#064E3B' } as const;

/** Faceted emerald-glass "Y" on its app-icon tile. Decorative: pair it with the wordmark. */
export function BrandMark() {
  const gradientId = useId();
  return (
    <span
      aria-hidden
      className="yb-glass-emerald grid size-[38px] shrink-0 place-items-center rounded-[10px]"
    >
      <svg viewBox="0 0 100 99" className="size-6">
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#A7F3D0" />
          <stop offset="1" stopColor="#34D399" />
        </linearGradient>
        {PIECES.map((points) => (
          <polygon key={points} points={points} fill={`url(#${gradientId})`} />
        ))}
        {FACETS.map(({ points, tint, opacity }) => (
          <polygon key={points} points={points} fill={TINT[tint]} fillOpacity={opacity} />
        ))}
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
        <span className="text-xl font-extrabold text-ink">{name}</span>
        {tagline && <span className="text-xs font-semibold text-emerald-deep">{tagline}</span>}
      </span>
    </span>
  );
}

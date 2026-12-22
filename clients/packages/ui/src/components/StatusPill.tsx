import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

const tones = {
  success: 'a',
  gold: 'r',
  lime: 's',
  danger: 'x',
  vip: 'vip',
  neutral: '',
} as const;

export interface StatusPillProps {
  tone?: keyof typeof tones;
  /** Leading dot, for live states. */
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

export function StatusPill({ tone = 'neutral', dot = false, className, children }: StatusPillProps) {
  return (
    <span
      className={cn(
        's-tag',
        tones[tone],
        className,
      )}
    >
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

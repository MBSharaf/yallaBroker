import { Button } from '@base-ui/react/button';
import { clsx } from 'clsx';
import type { ComponentProps } from 'react';

const variants = {
  primary: 'yb-glass-emerald hover:brightness-115',
  glass: 'yb-glass-card text-ink hover:bg-white',
  danger: 'rounded-btn bg-danger text-white hover:brightness-110',
  ghost: 'border border-transparent text-emerald-deep hover:bg-mint-tint/60',
} as const;

const sizes = {
  md: 'h-11 px-5 text-sm',
  sm: 'h-9 px-3.5 text-sm',
  icon: 'size-11 text-sm',
} as const;

interface ButtonLook {
  variant?: keyof typeof variants;
  /** `icon` buttons show no text, so give them an `aria-label`. */
  size?: keyof typeof sizes;
}

/** The button look, for links. Links must stay `<a>`, so they cannot use `GlassButton`. */
export function buttonClass({ variant = 'primary', size = 'md' }: ButtonLook = {}) {
  return clsx(
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-btn font-semibold whitespace-nowrap transition active:scale-[0.98] data-disabled:cursor-not-allowed data-disabled:opacity-50 motion-reduce:transition-none',
    variants[variant],
    sizes[size],
  );
}

export interface GlassButtonProps
  extends ButtonLook, Omit<ComponentProps<typeof Button>, 'className'> {
  className?: string;
}

export function GlassButton({ variant, size, className, ...props }: GlassButtonProps) {
  return <Button className={clsx(buttonClass({ variant, size }), className)} {...props} />;
}

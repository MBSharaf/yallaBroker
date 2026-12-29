import { Button } from '@base-ui/react/button';
import { useState, type ComponentProps } from 'react';
import { cn } from '../lib/cn';
import { Dots } from './Dots';

const variants = {
  primary: 's-main-pill',
  mint: 'bg-none bg-[#BEF9E3] text-[#002C14]',
  /** The one button of a card that waits for an answer. */
  warm: 's-warm',
  glass: '',
  danger: 's-danger',
  ghost: 's-quiet',
} as const;

const sizes = {
  md: '',
  sm: 's-sm',
  icon: 's-ico',
} as const;

interface ButtonLook {
  variant?: keyof typeof variants;
  /** `icon` buttons show no text, so give them an `aria-label`. */
  size?: keyof typeof sizes;
}

/** The pill look, also for links (`<a>`). */
export function buttonClass({ variant = 'primary', size = 'md' }: ButtonLook = {}) {
  return cn('s-pill shrink-0', variants[variant], sizes[size]);
}

export interface GlassButtonProps
  extends ButtonLook, Omit<ComponentProps<typeof Button>, 'className'> {
  className?: string;
  /** The server is answering. The button cannot be pressed, and dots replace its words if it is the one that was pressed. */
  busy?: boolean;
}

export function GlassButton({ variant, size, className, busy = false, disabled, onClick, children, ...props }: GlassButtonProps) {
  const [pressed, setPressed] = useState(false);
  const [wasBusy, setWasBusy] = useState(busy);
  if (busy !== wasBusy) {
    setWasBusy(busy);
    if (!busy) setPressed(false);
  }
  const waiting = busy && pressed;
  return (
    <Button
      className={cn(buttonClass({ variant, size }), waiting && 'yb-busy', className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={(event) => {
        setPressed(true);
        onClick?.(event);
      }}
      {...props}
    >
      {children}
      {waiting && <Dots />}
    </Button>
  );
}

import { clsx } from 'clsx';
import { Check } from 'lucide-react';

export interface StepperProps {
  label: string;
  steps: string[];
  /** Zero-based index of the step in progress. */
  current: number;
}

export function Stepper({ label, steps, current }: StepperProps) {
  return (
    <ol aria-label={label} className="flex items-center gap-2">
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li
            key={step}
            aria-current={active ? 'step' : undefined}
            className="flex items-center gap-2"
          >
            {index > 0 && (
              <span
                className={clsx('h-0.5 w-4 sm:w-8', done || active ? 'bg-emerald-deep' : 'bg-ink/15')}
              />
            )}
            <span
              className={clsx(
                'flex h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold whitespace-nowrap sm:px-4',
                active && 'yb-glass-emerald',
                done && 'bg-mint-tint text-emerald-deep',
                !active && !done && 'border border-ink/15 text-ink-soft',
              )}
            >
              {done ? (
                <Check aria-hidden className="size-4" />
              ) : (
                <span className="tabular-nums">{index + 1}</span>
              )}
              <span className={clsx(!active && 'max-md:sr-only')}>{step}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

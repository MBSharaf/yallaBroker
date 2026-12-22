import { Check } from '../icons';
import { cn } from '../lib/cn';

export interface StepperProps {
  label: string;
  steps: string[];
  /** Zero-based index of the step in progress. */
  current: number;
}

export function Stepper({ label, steps, current }: StepperProps) {
  return (
    <ol aria-label={label} className="s-steps">
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li
            key={step}
            aria-current={active ? 'step' : undefined}
            className={cn(done && 'done')}
          >
            <b className="tabular-nums">{done ? <Check aria-hidden className="size-3.5" /> : index + 1}</b>
            <span className={cn(!active && 'max-md:sr-only')}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}

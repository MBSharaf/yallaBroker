import { Field } from '@base-ui/react/field';
import { ChevronDown } from '../icons';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps extends Omit<ComponentProps<'select'>, 'className' | 'children'> {
  label: string;
  /** Keeps the label for screen readers only, for compact filter bars. */
  hideLabel?: boolean;
  options: SelectOption[];
  className?: string;
}

/** Labelled native select: it keeps the platform picker on phones. */
export function SelectField({
  label,
  hideLabel = false,
  options,
  className,
  ...select
}: SelectFieldProps) {
  return (
    <Field.Root className={cn('flex flex-col gap-1.5', className)}>
      <Field.Label className={hideLabel ? 'sr-only' : 'text-sm text-ink-soft'}>
        {label}
      </Field.Label>
      <span className="relative">
        <Field.Control
          render={
            <select {...select}>
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          }
          className="h-11 w-full cursor-pointer appearance-none rounded-input border border-hairline bg-surface ps-3.5 pe-10 text-[0.9375rem] font-medium text-ink hover:border-ink/25 disabled:cursor-not-allowed disabled:opacity-60"
        />
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
        />
      </span>
    </Field.Root>
  );
}

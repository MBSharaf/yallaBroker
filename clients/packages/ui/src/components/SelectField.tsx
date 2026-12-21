import { Field } from '@base-ui/react/field';
import { ChevronDown } from 'lucide-react';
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
    <Field.Root className={cn('flex flex-col gap-2', className)}>
      <Field.Label className={hideLabel ? 'sr-only' : 'text-sm font-semibold text-ink'}>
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
          className="h-12 w-full cursor-pointer appearance-none rounded-input border border-hairline bg-surface ps-4 pe-10 text-[15px] text-ink hover:border-ink/25 disabled:cursor-not-allowed disabled:opacity-60"
        />
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
        />
      </span>
    </Field.Root>
  );
}

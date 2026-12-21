import { Field } from '@base-ui/react/field';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

export interface TextFieldProps extends Omit<ComponentProps<typeof Field.Control>, 'className'> {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
}

/** Labelled input. Set `dir="ltr"` for emails, phone numbers and codes. */
export function TextField({ label, hint, error, className, ...control }: TextFieldProps) {
  return (
    <Field.Root invalid={Boolean(error)} className={cn('flex flex-col gap-2', className)}>
      <Field.Label className="text-sm font-semibold text-ink">{label}</Field.Label>
      <Field.Control
        className="h-12 w-full rounded-input border border-hairline bg-surface px-4 text-[15px] text-ink transition-colors placeholder:text-ink-muted hover:border-ink/25 data-invalid:border-danger rtl:text-right"
        {...control}
      />
      {hint && !error && (
        <Field.Description className="text-xs text-ink-soft">{hint}</Field.Description>
      )}
      <Field.Error match={Boolean(error)} className="text-xs font-semibold text-danger">
        {error}
      </Field.Error>
    </Field.Root>
  );
}

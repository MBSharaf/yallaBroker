import type { ComponentProps } from 'react';

export interface CheckboxFieldProps extends Omit<ComponentProps<'input'>, 'type' | 'className'> {
  label: string;
  hint?: string;
}

export function CheckboxField({ label, hint, ...input }: CheckboxFieldProps) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-input p-2 text-sm hover:bg-mint-tint/30 has-disabled:cursor-not-allowed has-disabled:opacity-60 has-disabled:hover:bg-transparent">
      <input
        type="checkbox"
        className="mt-0.5 size-4.5 shrink-0 cursor-[inherit] accent-emerald-deep"
        {...input}
      />
      <span>
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-xs text-ink-soft">{hint}</span>}
      </span>
    </label>
  );
}

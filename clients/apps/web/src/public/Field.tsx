import { cn } from '@yallabroker/ui';
import { useId, type ComponentProps } from 'react';

interface Labelled {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
}

/** What screen readers need to connect a control with its hint or error. */
function useFieldParts({ label, hint, error, className }: Labelled) {
  const id = useId();
  const note = error ?? hint;
  return {
    control: { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note ? `${id}-note` : undefined },
    className: cn('pub-field', className),
    label: <label htmlFor={id}>{label}</label>,
    note: note && (
      <p id={`${id}-note`} className={error ? 'pub-error' : 'pub-hint'}>
        {note}
      </p>
    ),
  };
}

export type FieldProps = Labelled & Omit<ComponentProps<'input'>, 'className'>;

/** Set `dir="ltr"` for emails, phone numbers and codes. */
export function Field({ label, hint, error, className, ...input }: FieldProps) {
  const parts = useFieldParts({ label, hint, error, className });
  return (
    <div className={parts.className}>
      {parts.label}
      <input {...input} {...parts.control} />
      {parts.note}
    </div>
  );
}

export function TextArea({ label, hint, error, className, ...area }: Labelled & Omit<ComponentProps<'textarea'>, 'className'>) {
  const parts = useFieldParts({ label, hint, error, className });
  return (
    <div className={parts.className}>
      {parts.label}
      <textarea {...area} {...parts.control} />
      {parts.note}
    </div>
  );
}

interface SelectProps extends Labelled, Omit<ComponentProps<'select'>, 'className' | 'children'> {
  options: { value: string; label: string }[];
}

export function Select({ label, hint, error, className, options, ...select }: SelectProps) {
  const parts = useFieldParts({ label, hint, error, className });
  return (
    <div className={parts.className}>
      {parts.label}
      <select {...select} {...parts.control}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {parts.note}
    </div>
  );
}

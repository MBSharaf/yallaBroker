import { TextField, type TextFieldProps } from '@yallabroker/ui';
import type { UseFormReturn } from 'react-hook-form';
import type { OnboardingCopy } from '@yallabroker/core/copy';
import type { ApplicationForm, ErrorKey } from '@yallabroker/core';

export type ApplicationFormApi = UseFormReturn<ApplicationForm>;
type TextFieldName = keyof OnboardingCopy['fields'];

interface FormFieldProps extends Omit<TextFieldProps, 'label' | 'error' | 'form' | 'name'> {
  copy: OnboardingCopy;
  form: ApplicationFormApi;
  name: TextFieldName;
}

/** A text field wired to the application form, with its translated label and error. */
export function FormField({ copy, form, name, ...props }: FormFieldProps) {
  const error = form.formState.errors[name]?.message as ErrorKey | undefined;
  return (
    <TextField
      label={copy.fields[name]}
      error={error && copy.errors[error]}
      {...form.register(name)}
      {...props}
    />
  );
}

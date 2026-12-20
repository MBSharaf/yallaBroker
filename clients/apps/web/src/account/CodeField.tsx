import { TextField } from '@yallabroker/ui';

export function CodeField({ label }: { label: string }) {
  return (
    <TextField
      name="code"
      label={label}
      dir="ltr"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      required
    />
  );
}

import type { OnboardingCopy } from '@yallabroker/core/copy';
import { FormField, type ApplicationFormApi } from './FormField';

export function AccountStep({ copy, form }: { copy: OnboardingCopy; form: ApplicationFormApi }) {
  const field = { copy, form };
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <FormField {...field} name="ownerFullName" autoComplete="name" />
      <FormField
        {...field}
        name="ownerEmail"
        type="email"
        dir="ltr"
        autoComplete="username"
        hint={copy.ownerEmailHint}
      />
      <FormField
        {...field}
        name="ownerPassword"
        type="password"
        dir="ltr"
        autoComplete="new-password"
        hint={copy.passwordHint}
      />
      <FormField {...field} name="officialEmail" type="email" dir="ltr" autoComplete="off" />
      <FormField
        {...field}
        name="address"
        autoComplete="street-address"
        className="sm:col-span-2"
      />
    </div>
  );
}

import { z } from 'zod';

/** Messages are keys into the onboarding copy, so one schema serves both languages. */
export type ErrorKey =
  | 'required'
  | 'tooLong'
  | 'email'
  | 'phone'
  | 'passwordWeak'
  | 'emailTaken'
  | 'registerTaken'
  | 'rejected';

const message = (key: ErrorKey) => key;

const text = (max: number) =>
  z.string().trim().min(1, message('required')).max(max, message('tooLong'));
const email = text(256).pipe(z.email(message('email')));

// Same rules as StrongPassword in the API's IdentityValidators.cs
const password = z
  .string()
  .min(1, message('required'))
  .max(128, message('tooLong'))
  .refine(
    (value) =>
      !value ||
      (value.length >= 10 &&
        [/[A-Z]/, /[a-z]/, /[0-9]/, /[^a-zA-Z0-9]/].every((rule) => rule.test(value))),
    message('passwordWeak'),
  );

export const applicationSchema = (goeicRequired: boolean) =>
  z
    .object({
      role: z.enum(['developer', 'brokerage']),
      ownerFullName: text(200),
      ownerEmail: email,
      ownerPassword: password,
      officialEmail: email,
      address: text(500),
      legalName: text(200),
      commercialRegisterNo: text(100),
      taxCardNo: text(100),
      phoneNumber: text(50).pipe(z.string().regex(/^\+?[\d\s()-]{8,}$/, message('phone'))),
      hasGoeic: z.boolean(),
      goeicRegistryNo: z.string().trim().max(100, message('tooLong')),
    })
    .refine((form) => !(goeicRequired || form.hasGoeic) || form.goeicRegistryNo !== '', {
      path: ['goeicRegistryNo'],
      message: message('required'),
      // Report this alongside other errors instead of after they are all fixed.
      when: () => true,
    });

export type ApplicationForm = z.infer<ReturnType<typeof applicationSchema>>;

export const ACCOUNT_FIELDS = [
  'ownerFullName',
  'ownerEmail',
  'ownerPassword',
  'officialEmail',
  'address',
] as const satisfies (keyof ApplicationForm)[];

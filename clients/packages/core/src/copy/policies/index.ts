import { acceptableUsePolicy } from './acceptableUse';
import { cookiePolicy } from './cookies';
import { dataDeletionPolicy } from './dataDeletion';
import type { PolicyId } from './ids';
import { privacyPolicy } from './privacy';
import { refundPolicy } from './refunds';
import { termsOfUse } from './terms';
import type { PolicyCopy } from './types';

export const policies: Record<PolicyId, PolicyCopy> = {
  privacy: privacyPolicy,
  terms: termsOfUse,
  refunds: refundPolicy,
  cookies: cookiePolicy,
  'acceptable-use': acceptableUsePolicy,
  'data-deletion': dataDeletionPolicy,
};

/** Set this to the day of the change whenever a policy text changes. */
export const POLICIES_UPDATED_ON = '2026-12-22';

export * from './ids';
export type { Policy, PolicyCopy, PolicySection } from './types';

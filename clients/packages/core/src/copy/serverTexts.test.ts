import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { planFeatureText, systemNoticeText, activityText } from './serverTexts';

const ARABIC = /\p{Script=Arabic}/u;
const seeder = readFileSync(
  new URL('../../../../../backend/src/Modules/Billing/Persistence/BillingCatalogSeeder.cs', import.meta.url),
  'utf8',
);
/** The bracketed lists of texts in the seeder that hold a space are the features; the others are plan codes. */
const features = [...seeder.matchAll(/\["[^\]]*"\]/g)]
  .flatMap(([list]) => JSON.parse(list) as string[])
  .filter((text) => text.includes(' '));

it('has Arabic for every feature the server puts on a plan', () => {
  expect(features.length).toBeGreaterThan(20);
  expect(features.filter((text) => !ARABIC.test(planFeatureText(text, 'ar')))).toEqual([]);
});

it('keeps the English, and shows an unknown feature as the server wrote it', () => {
  expect(planFeatureText('0% Sales Commission', 'en')).toBe('0% Sales Commission');
  expect(planFeatureText('Something New', 'ar')).toBe('Something New');
});

it.each([
  ['Karim Adel joined the conversation (Human Advisor).', 'Karim Adel دخل المحادثة.'],
  ['Broker requested a human sales advisor.', 'البروكر عايز يكلم موظف.'],
  ['Broker requested a human sales advisor: Payment plan', 'البروكر عايز يكلم موظف: Payment plan'],
  ['Conversation returned to the AI assistant.', 'المساعد رجع يرد.'],
  ['Something else.', 'Something else.'],
])('says the chat notice "%s" in Arabic', (text, arabic) => {
  expect(systemNoticeText(text, 'ar')).toBe(arabic);
});

it('keeps a chat notice in English, in plain words', () => {
  expect(systemNoticeText('Karim Adel joined the conversation (Human Advisor).', 'en')).toBe('Karim Adel joined the chat.');
  expect(systemNoticeText('Something else.', 'en')).toBe('Something else.');
});

it.each([
  ['Registered CIL CIL-20261222-AB12CD for Karim Adel (Palm Crest East).', 'سجل العميل برقم CIL-20261222-AB12CD'],
  ['Created Deal DEAL-20261222-B63B28 from CIL CIL-20261222-AB12CD.', 'عمل الصفقة DEAL-20261222-B63B28'],
  ['Commission COM-1 created for Deal DEAL-1 (188,000.00 EGP).', 'سجل العمولة COM-1'],
  ['Status changed: Eligible -> Approved.', 'غيّر حالة العمولة'],
  ['Recorded payout of 88,000.00 EGP via BankTransfer (Ref: W-1). Remaining: 100,000.00.', 'سجل دفعة 88,000.00'],
  ['Invited Mona Karim (mona@example.com) as Sales Agent.', 'دعا Mona Karim'],
  ['A sentence that nobody translated.', 'A sentence that nobody translated.'],
])('says the activity "%s" in Arabic', (text, arabic) => {
  expect(activityText(text, 'ar')).toBe(arabic);
  expect(activityText(text, 'en')).toBe(text);
});

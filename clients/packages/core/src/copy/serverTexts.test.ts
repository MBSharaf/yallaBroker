import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { planFeatureText, systemNoticeText } from './serverTexts';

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
  ['Karim Adel joined the conversation (Human Advisor).', 'انضم Karim Adel إلى المحادثة (موظف بشري).'],
  ['Broker requested a human sales advisor.', 'طلب الوسيط التحدث مع موظف مبيعات.'],
  ['Broker requested a human sales advisor: Payment plan', 'طلب الوسيط التحدث مع موظف مبيعات: Payment plan'],
  ['Conversation returned to the AI assistant.', 'عادت المحادثة إلى المساعد الذكي.'],
  ['Something else.', 'Something else.'],
])('says the chat notice "%s" in Arabic', (text, arabic) => {
  expect(systemNoticeText(text, 'ar')).toBe(arabic);
  expect(systemNoticeText(text, 'en')).toBe(text);
});

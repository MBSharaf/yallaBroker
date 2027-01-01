import { expect, it } from 'vitest';
import { waitingReasonText } from './chat';

const GENERAL = 'البروكر محتاج موظف يرد عليه.';

it.each([
  ['broker asking about commission', GENERAL],
  ['Broker requested a human sales advisor.', 'البروكر عايز يكلم موظف.'],
  ['Broker requested a human sales advisor: Payment plan', 'البروكر عايز يكلم موظف: Payment plan'],
  ['البروكر بيسأل عن العمولة', 'البروكر بيسأل عن العمولة'],
])('gives the reason "%s" in Arabic', (reason, arabic) => {
  expect(waitingReasonText(reason, 'ar')).toBe(arabic);
});

it('keeps the reason of the assistant in English', () => {
  expect(waitingReasonText('broker asking about commission', 'en')).toBe('broker asking about commission');
});

import { expect, it } from 'vitest';
import { formatAmount, PLANS } from './plans';

it('applies exactly the advertised 25% launch offer to every paid plan', () => {
  for (const plan of Object.values(PLANS).flat()) {
    if (plan.price > 0) expect(plan.price).toBe((plan.regularPrice ?? 0) * 0.75);
  }
});

it('formats amounts with grouping and a plus for "from" prices', () => {
  expect(formatAmount(8_550)).toBe('8,550');
  expect(formatAmount(36_000, true)).toBe('36,000+');
});

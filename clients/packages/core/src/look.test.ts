import { expect, it } from 'vitest';
import { daylightAt } from './daylight';
import { NOTCH, notchMove, notchPath } from './notch';

it('moves the ball from one section to the next and lands exactly on it', () => {
  expect(notchMove(50, 230, 0)).toEqual({ x: 50, lift: 0, open: 1, stretch: 1 });
  const landed = notchMove(50, 230, 1);
  expect(landed.x).toBeCloseTo(230);
  expect(landed.lift).toBeCloseTo(0);
  expect(landed.open).toBeCloseTo(1);
  expect(notchMove(50, 230, 0.4).lift).toBeGreaterThan(15);
});

it('keeps the outline inside the bar, also for the first and the last section', () => {
  for (const x of [46, 175, 305]) {
    const numbers = notchPath(351, x, 1).match(/-?[\d.]+/g)?.map(Number) ?? [];
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(351);
  }
  expect(notchPath(351, 175, 0)).not.toContain(` ${NOTCH.depth}`);
});

it('lights the photo by the clock', () => {
  expect([6, 12, 17, 22, 2].map(daylightAt)).toEqual(['dawn', 'day', 'sunset', 'night', 'night']);
});

export type Daylight = 'dawn' | 'day' | 'sunset' | 'night';

/** The light on the photo at the top of a screen follows the clock of the person who looks at it. */
export function daylightAt(hour: number): Daylight {
  if (hour >= 5 && hour < 9) return 'dawn';
  if (hour >= 9 && hour < 16) return 'day';
  if (hour >= 16 && hour < 19) return 'sunset';
  return 'night';
}

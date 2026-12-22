import { useState } from 'react';

/** The time when the page opened. It stays the same while the page is on screen, so nothing jumps between renders. */
export function useNow() {
  const [now] = useState(() => Date.now());
  return now;
}

import { useSyncExternalStore } from 'react';
import { prefersReducedMotion } from './gsap';

function subscribe(change: () => void) {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', change);
  return () => media.removeEventListener('change', change);
}

export const useReducedMotion = () => useSyncExternalStore(subscribe, prefersReducedMotion);

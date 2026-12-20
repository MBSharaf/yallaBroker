import type { RefObject } from 'react';
import { gsap, prefersReducedMotion, useGSAP } from './gsap';

const ACCENT = '#10B981';

/** Returns a function that plays the emerald "saved / locked" pulse on an element. */
export function usePulse(ref: RefObject<HTMLElement | null>) {
  const { contextSafe } = useGSAP();

  return () => {
    const element = ref.current;
    if (!element || prefersReducedMotion()) return;

    const play = contextSafe(() => {
      gsap.fromTo(
        element,
        { scale: 1.02, borderColor: ACCENT },
        {
          scale: 1,
          duration: 0.5,
          ease: 'power2.out',
          overwrite: true,
          clearProps: 'transform,borderColor',
        },
      );
    });
    play();
  };
}

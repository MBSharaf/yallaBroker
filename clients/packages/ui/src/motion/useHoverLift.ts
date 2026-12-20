import type { RefObject } from 'react';
import { gsap, useGSAP } from './gsap';

const LIFT = { y: -4, duration: 0.24, ease: 'power2.out' } as const;

/** Raises an element while a mouse pointer is over it. The glow is CSS (`.yb-interactive`). */
export function useHoverLift(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useGSAP(
    () => {
      const element = ref.current;
      if (!enabled || !element) return;

      const media = gsap.matchMedia();
      media.add('(hover: hover) and (prefers-reduced-motion: no-preference)', () => {
        const raise = () => gsap.to(element, { ...LIFT, overwrite: 'auto' });
        const lower = () => gsap.to(element, { ...LIFT, y: 0, overwrite: 'auto' });
        element.addEventListener('mouseenter', raise);
        element.addEventListener('mouseleave', lower);
        return () => {
          element.removeEventListener('mouseenter', raise);
          element.removeEventListener('mouseleave', lower);
          gsap.killTweensOf(element);
        };
      });
      return () => media.revert();
    },
    { dependencies: [enabled], revertOnUpdate: true },
  );
}

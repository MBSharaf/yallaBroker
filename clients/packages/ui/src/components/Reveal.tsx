import { useRef, type ComponentProps } from 'react';
import { gsap, prefersReducedMotion, useGSAP } from '../motion/gsap';

/** Fades its direct children in, once, when the block scrolls into view. */
export function Reveal(props: Omit<ComponentProps<'div'>, 'ref'>) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    if (!ref.current || prefersReducedMotion()) return;
    gsap.from(ref.current.children, {
      opacity: 0,
      y: 24,
      duration: 0.6,
      stagger: 0.08,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
      scrollTrigger: { trigger: ref.current, start: 'clamp(top 85%)', once: true },
    });
  });

  return <div ref={ref} {...props} />;
}

import { useRef, type ComponentProps } from 'react';
import { gsap, prefersReducedMotion, ScrollTrigger, useGSAP } from '../motion/gsap';

/** Fades its direct children in smoothly on entry (immediately when already in viewport). */
export function Reveal(props: Omit<ComponentProps<'div'>, 'ref'>) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const rect = el.getBoundingClientRect();
    const inViewNow = rect.top < window.innerHeight * 0.96;

    if (inViewNow) {
      gsap.from(el.children, {
        opacity: 0,
        y: 18,
        duration: 0.55,
        stagger: 0.07,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      return;
    }

    gsap.from(el.children, {
      opacity: 0,
      y: 22,
      duration: 0.55,
      stagger: 0.07,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
      scrollTrigger: { trigger: el, start: 'top 92%', once: true },
    });
    ScrollTrigger.refresh();
  });

  return <div ref={ref} {...props} />;
}

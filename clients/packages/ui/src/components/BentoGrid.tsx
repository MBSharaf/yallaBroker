import { useRef, type ComponentProps } from 'react';
import { cn } from '../lib/cn';
import { gsap, prefersReducedMotion, useGSAP } from '../motion/gsap';

/** Card grid whose direct children enter one after another. Remount it (route change) to replay. */
export function BentoGrid({ className, ...props }: Omit<ComponentProps<'div'>, 'ref'>) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    if (!ref.current || prefersReducedMotion()) return;
    gsap.from(ref.current.children, {
      opacity: 0,
      y: 18,
      scale: 0.985,
      duration: 0.45,
      stagger: 0.06,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
    });
  });

  return <div ref={ref} className={cn('grid gap-5 lg:gap-6', className)} {...props} />;
}
